# Rockfall

Side by sides keep leaving the trail and tearing up the mountain. They run to a timetable. You're the boulder: watch the flyover, then time your run to catch every group, jumping onto some and burying the rest in rock slides.

For 1 to 4 people, taking turns on one device or online, each on their own.

**What being a convoy means here:** the three trucks, Rust, Slate and Ochre, stayed on the trail, crawling along it in a line. You're on their side. Hit one and you've lost the clean sweep.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small renderer in `../../assets/3d/`, which No Way Back uses too.

- `sim.js`: the rules, with no drawing in them. The boulder, the rock slides, what a wreck is worth and each mountain's timetable are the tables at the top
- `land.js`: real heights around each pass, used for the mountain far to either side ([where it came from](../../track-credits.md#rockfalls-mountains))
- `draw.js`: the mountain, the boulder, the dirt bikes, four-wheelers and side by sides, and what comes off them
- `game.js`: input, screens, turns, playing online and the frame loop. `sound.js`: what you hear

## The rules

- **A flyover comes first.** It goes down the mountain showing where each group will be and when, and where the rock piles are. It doesn't show your route: working that out is the game. A tap or Space skips it, and nothing counts until you let go
- You start at the top of a chute on a spur, with a wall on one side and a long drop on the other. Lean to pick your line, then let go. After 20 seconds it goes by itself. The traffic doesn't start until it does
- **Push** to go faster and **brake** to go slower. The groups cross at set times, the same every run, and the little sign says whether you're early or late for the next one
- Boulders are perched along the chute. Touch one to knock it loose, and it follows you off the lip
- The chute ends in the first jump. In the air, lean to move sideways, and **slam** to come straight down: that's how you choose where you land. The red ring is where a slam would hit, the pale one where you'd come down if you let it fly
- Two more ramps, flagged in red, stand on the open mountain below. Roll over one to fly again
- **Rock piles** with red flags are perched on the way. Roll into one and it slides to a spot off to the side, taking a few seconds to get there. The scree below each pile shows which way it'll go. Set it off at the right time and it arrives as the side by sides do
- Other groups you come down on yourself, off a jump
- Seven groups cross the mountain nose to tail, and one is camped at the bottom. Hit any one of a line and it goes right down it. Catch all eight for a clean sweep, worth $500,000
- One more camp is hidden. The flyover doesn't show it
- The three trucks on the trail are on your side
- A side by side you land right on counts triple. Wrecks knock into each other, loose boulders get rolling, fuel drums go off and haulers explode
- Each wreck is damage in dollars: $8,000 for a dirt bike, $10,000 for a four-wheeler, $12,000 for a two-seat side by side, $18,000 for a four-seater and $25,000 for one hauling gas. Bikes fly furthest. Drums are $30,000. Wrecks close together count for more, up to four times
- Once your boulder has stopped, the view goes to any slides still on the move
- The run ends when the boulder has stopped at the bottom, the slides have run out and everything has settled

There is no chance in the rules. The same rolling always gives the same run, so the flyover’s times can always be met, and there may be a better way than the one they were drawn up for.

To change a mountain's timetable, edit its `plan` and `beats` in `sim.js`. The times aren't written down: the plan is rolled down an empty mountain, and each group is set to be at its place when the plan gets there. That keeps every beat reachable.

| Pass | What's different |
| --- | --- |
| Imogene Pass | A wider chute and wider ramps |
| Black Bear Pass | Snow, tighter bends, and the drop on the other side |
| Ophir Pass | The narrowest chute and ramps, smaller groups and faster ones |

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
