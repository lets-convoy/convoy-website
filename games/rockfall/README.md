# Rockfall

Side by sides keep leaving the trail and tearing up the mountain. You've got three boulders at the top of the valley. Aim one, let go, and watch it set off rocks that set off more rocks and trees, until the whole hillside is coming down on them.

For 1 to 4 people, taking turns on one device or online, each on their own.

**What being a convoy means here:** the three trucks, Rust, Slate and Ochre, stayed on the trail. They race down it alongside your avalanche, and rocks go round them.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small renderer in `../../assets/3d/`, which No Way Back uses too.

- `sim.js`: the rules, with no drawing in them. The boulder, the rocks, the trees, what a wreck is worth and each mountain are the tables at the top
- `land.js`: real heights around each pass, used for the mountain far to either side ([where it came from](../../track-credits.md#rockfalls-mountains))
- `draw.js`: the mountain, the boulder, the river and trail, the dirt bikes, four-wheelers and side by sides, and what comes off them
- `game.js`: input, screens, turns, playing online and the frame loop. `sound.js`: what you hear

## The rules

- **A flyover comes first.** It opens on the whole mountain, then goes down it, numbering the groups. A tap or Space skips it
- **Aim, then let go.** That's your only say: from then on it's gravity. After 30 seconds it goes by itself
- You get **three boulders**. Wrecks stay down, so send each one somewhere new. The go ends early if you've caught everything
- The mountain is steep open hillside, with a river down the middle and hills to either side. Rocks run off the hills and settle toward the river
- **Loose rocks** sit in stacks and scattered about. Hit one hard enough and it starts rolling, and can start more
- **Trees** break and fall, crushing what's under them. **Crags** don't budge, and send rocks off in a new direction
- **Fuel drums** go off when anything touches them
- Six groups drive to and fro across the hill, and one is camped at the bottom. Hit any one of a line and it goes right down it. Catch all seven for a clean sweep, worth $500,000, plus $250,000 for each boulder you didn't need
- One more camp is hidden. The flyover doesn't show it
- Each wreck is damage in dollars: $8,000 for a dirt bike, $10,000 for a four-wheeler, $12,000 for a two-seat side by side, $18,000 for a four-seater and $25,000 for one hauling gas. Bikes fly furthest. Drums are $30,000. Wrecks close together count for more, up to four times, and one your boulder hits itself counts triple

There is no chance in the rules. The same aim always gives the same avalanche.

To change a mountain, edit its `hills`, `nests` (stacks of rocks), `woods`, `crags`, `tanks` and `groups` in `sim.js`, then run the bot. Sideways positions are measured from the river.

| Pass | What's different |
| --- | --- |
| Ophir Pass, the easiest | Loose talus, with the most stacks of rocks |
| Imogene Pass | Thick pine woods, and a couple of crags |
| Black Bear Pass, the hardest | Snow, knuckled hills and crags that send rocks off line |

## Controls

| | Aim | Let go | Pause |
| --- | --- | --- | --- |
| Keyboard | A and D, left and right, or drag with the mouse | Space | P or Escape |
| Touch | Swipe, or the two arrows | Let go | The button at the top |
| Controller | Left stick or arrow pad | A | Menu |

M mutes and V opens the volume window.

## Playing online

Guests say they're ready in the lobby, then the host starts. Everyone aims their own boulders down the same mountain at once. Each has their own traffic, so nobody can take another's wrecks. Most damage wins. The host's device only passes scores and boulders around.

## Scores

Each mountain has its own high score table, for the most damage.

## Tests

- `node tests/bot.js`: tries every aim in plain Node, for tuning. The best aim for each boulder in turn should catch every group on every mountain, and Black Bear shouldn't fall to aiming straight
- `node tests/play.js [folder for screenshots]`: the real page at seven sizes, with keys, touch and a controller
- `node tests/online.js`: three browsers. Needs `peer`, or `PLAY=` the address of our server
