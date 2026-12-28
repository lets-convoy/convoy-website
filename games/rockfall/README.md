# Rockfall

Side by sides keep leaving the trail and tearing up the mountain. You're the boulder: roll down, hit the jumps and slam down on them.

For 1 to 4 people, taking turns on one device or online, each on their own.

**What being a convoy means here:** the three trucks, Rust, Slate and Ochre, stayed on the trail, crawling along it in a line. You're on their side. Hit one and the meter empties.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small renderer in `../../assets/3d/`, which No Way Back uses too.

- `sim.js`: the rules, with no drawing in them. The boulder, the explosion, what a wreck is worth and the traffic's routes are the tables at the top
- `land.js`: real heights around each pass, used for the mountain far to either side ([where it came from](../../track-credits.md#rockfalls-mountains))
- `draw.js`: the mountain, the boulder, the side by sides and what comes off them
- `game.js`: input, screens, turns, playing online and the frame loop. `sound.js`: what you hear

## The rules

- You start at the top of a chute on a spur, with a wall on one side and a long drop on the other. Lean to pick your line, then let go. After 20 seconds it goes by itself. The traffic doesn't start until it does
- Boulders are perched along the chute. Touch one to knock it loose, and it follows you off the lip
- The chute ends in the first jump. In the air, lean to move sideways, and **slam** to come straight down: that's how you choose where you land. The red ring is where a slam would hit, the pale one where you'd come down if you let it fly
- Two more ramps, flagged in red, stand on the open mountain below. Roll over one to fly again
- The side by sides are all off the trail, doing donuts, running in conga lines and camped out. The three trucks on the trail are on your side
- A side by side you land right on counts triple. Wrecks knock into each other, loose boulders get rolling, fuel drums go off and haulers explode
- Each wreck is damage in dollars: $12,000 for a two-seater, $18,000 for a four-seater and $25,000 for a hauler. Drums are $30,000. Wrecks close together count for more, up to four times
- Wrecks cover the boulder in oil and gas. When the meter is full, **ignite** it: it wrecks everything close by and leaps for the thickest traffic ahead
- The run ends when the boulder has stopped at the bottom and everything has settled

There is no chance in the rules. The same rolling always gives the same run, so there is a best line on each pass to find.

| Pass | What's different |
| --- | --- |
| Imogene Pass | A wider chute and wider ramps |
| Black Bear Pass | Snow, tighter bends, and the drop on the other side |
| Ophir Pass | The narrowest chute and ramps, and the most fuel |

## Controls

| | Lean | Let go, slam or ignite | Pause |
| --- | --- | --- | --- |
| Keyboard | A and D, or the arrows | Space | P or Escape |
| Touch | The two arrows | The round button | The button at the top |
| Controller | Left stick or arrow pad | A or RT | Menu |

M mutes and V opens the volume window.

## Playing online

Guests say they're ready in the lobby, then the host starts. Everyone rolls their own boulder down the same mountain at once, and sees the others'. Each has their own traffic, so nobody can take another's wrecks. Most damage wins. The host's device only passes scores and boulders around.

## Scores

Each mountain has its own high score table, for the most damage.

## Tests

- `node tests/bot.js`: scripted players in plain Node, for tuning. Slamming at the right moment should score far more than never slamming
- `node tests/play.js [folder for screenshots]`: the real page at seven sizes, with keys, touch and a controller
- `node tests/online.js`: three browsers. Needs `peer`, or `PLAY=` the address of our server
