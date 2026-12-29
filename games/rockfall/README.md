# Rockfall

Side by sides keep leaving the trail and tearing up the mountain. You've got one boulder at the top of the valley. Aim it, let go, steer it down, and watch it set off rocks that set off more rocks and trees, until the whole hillside is coming down on them.

For 1 to 4 people, taking turns on one device or online, each on their own.

**What being a convoy means here:** the three trucks, Rust, Slate and Ochre, stayed on the trail. They race down it alongside your avalanche, and rocks go round them.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small renderer in `../../assets/3d/`, which No Way Back uses too.

- `sim.js`: the rules, with no drawing in them. The boulder, the rocks, the trees, what a wreck is worth and each mountain are the tables at the top
- `packs.js`: the map packs, each mountain made by `daily.js`'s generator from a number
- `daily.js`: Today's Mountain, made from a number. `days.js` has the number for each date
- `land.js`: real heights around each pass, used for the mountain far to either side ([where it came from](../../track-credits.md#rockfalls-mountains))
- `draw.js`: the mountain, the boulder, the river and trail, the dirt bikes, four-wheelers and side by sides, and what comes off them
- `game.js`: input, screens, turns, playing online and the frame loop. `replay.js`: the tape of the last few seconds that replays play from. `sound.js`: what you hear

## The rules

- **A flyover comes first.** It opens on the whole mountain, then goes down it, numbering the groups. A tap or Space skips it
- **Aim, then let go.** After 30 seconds it goes by itself
- **Steer it** across the hill on the way down. It's big, fast and heavy: it ploughs through side by sides and trees without slowing much, and takes a moment to turn, so start early. A red marker shows which boulder is yours, and it never slows to a stop before the bottom
- **A hit you can’t see gets a replay.** If the first hit on a group is in view and close enough to make out, the game just carries on. If it isn’t, the crash happens first, then the game stops, the camera flies over as time winds back, plays it, and flies back to the boulder where you left it. A tap or Space skips it
- **Once your boulder is done**, at the bottom or stopped, the camera goes to whoever is still being hit
- **The ground carries on past the bottom** as a long run-out, so wrecks have somewhere to slide
- **A hit is a yard sale.** Wheels, panels, coolers and gas cans come off and stay where they land. It’s only looks: the rules never know
- You get **one boulder**. The go ends when everything has stopped moving
- The mountain is steep open hillside, with a river down the middle and hills to either side. Rocks run off the hills and settle toward the river
- **Loose rocks** sit in stacks and scattered about. Hit one hard enough and it starts rolling, and can start more
- **Trees** break and fall, crushing what's under them. **Crags** don't budge, and send rocks off in a new direction
- **Fuel drums** go off when anything touches them
- Six groups drive round and round in ovals on the hill, well spaced out, and one is camped at the bottom. Each one is only wrecked by what hits it, like a bowling pin: the boulder, a rock, a tree, a blast or another one tumbling into it. Catch all seven groups for a clean sweep, worth $500,000
- One more camp is hidden. The flyover doesn't show it
- **A second flyover follows the roll**, marking each group as all wrecked, partly wrecked or missed. A tap or Space skips it. Then the next mountain in the pack is picked, ready to roll. Online, everyone gets this flyover after each turn
- Each wreck is damage in dollars: $8,000 for a dirt bike, $10,000 for a four-wheeler, $12,000 for a two-seat side by side, $18,000 for a four-seater and $25,000 for one hauling gas. Bikes fly furthest. Drums are $30,000. Wrecks close together count for more, up to four times, and one your boulder hits itself counts triple

There is no chance in the rules. The same aim and steering always give the same avalanche.

To change a mountain, edit its `hills`, `nests` (stacks of rocks), `woods`, `crags`, `tanks` and `groups` in `sim.js`, then run the bot. Sideways positions are measured from the river.

| Pass, easiest first | What's different |
| --- | --- |
| Ophir Pass | Loose talus, with the most stacks of rocks |
| Engineer Pass | Open tundra, with fuel drums all over it |
| Imogene Pass | Thick pine woods, and a couple of crags |
| Black Bear Pass | Snow and knuckled hills |
| Poughkeepsie Gulch | Red rock, and a river that won't sit still, so neither will your line |

## Map packs

Eleven packs, picked with the arrows above the mountains. All are open from the start. **With more than one playing, online or on one device, the round carries on down the pack** from the mountain it starts on, adding up each player’s damage, and the most over all of them wins. Online, the host starts each next one. **Roll every mountain of a pack in order, from its first, on your own, and the damage adds up** to a high score for that pack. No mountain can be rolled again part way, and leaving for the menu ends the run.

The first is The San Juans, the five passes above. The other ten follow [No Way Back's circuits](../no-way-back/README.md#the-circuits), with a mountain for each stage: Home Roads, High Country, High Water, Big Air, Deep Winter, Fire Mountain, The Long Haul, Canyon Country, Snow Line, and Granite and Sand. The San Juans stands in for that circuit, and The Scenic Route is left out, so it stays a secret.

**Home Roads, High Country, High Water and Big Air have shapes of their own,** each a different problem:

- **Traverse:** long lines of traffic strung across the hill.
- **Ledges:** big steps to fly off.
- **Fork:** a rock spine down the middle, with groups on both sides.
- **Narrows:** rock walls squeeze the biggest group into a slot.
- **Field:** a few huge groups with fuel drums between them.

`packs.js` has them: the three in Home Roads by hand, and the rest from a number, which mirrors and shifts a shape so no two are alike. `ledges` makes a step, and a group’s sixth number squashes its oval. `tests/packs.js` rolls a stored line down each to prove everything can be caught.

Every other pack mountain is the same rules with its own look and mix of pieces: how many trees, crags, drums and hills, how the river swings, and how far rocks roll. The lava, the ice and the falling snow are only looks. `packs.js` lists them, and `daily.js` explains what can be changed. **After adding or changing a generated one, run `node tests/packs.js make`,** which finds it a number that can be beaten. Don't change one that's live, or its scores stop being fair.

## Today's Mountain

A new mountain every day, at midnight in New York, the same for everyone. It takes its look and pieces from one of the five passes, in turn, with its own river, hills, groups and name.

- On today's you pick **Practice** or **Real run**. Practice as often as you like. You get **three real runs**, solo, and those can go on the day's high score table. A real run is used when you let go, so watching the flyover costs nothing. The choice goes back to Practice after each real run
- After that, and on past days, roll as often as you like for fun. Group games never go on the table
- The arrows under the mountains go back through past days, and a shared link (`?day=2027-01-15`) opens that day

Every day in `days.js` has been played by script: one boulder can catch every group and the hidden camp, rough steering catches most of them, and letting it go straight is not enough. **After changing the rules in `sim.js` or `daily.js`, run `node tests/daily.js make`,** which replaces the coming days that no longer pass. Days that have been are never touched.

## Controls

| | Aim, then steer | Let go | Pause |
| --- | --- | --- | --- |
| Keyboard | A and D, or left and right. Dragging with the mouse aims too | Space | P or Escape |
| Touch | The two arrows. Swiping aims too | Let go | The button at the top |
| Controller | Left stick or arrow pad | A | Menu |

M mutes and V opens the volume window.

## Playing online

Guests say they're ready in the lobby, then the host starts. Everyone rolls down the same mountain, **one at a time**, in the order they joined, while the others watch it happen on their own screens. Each turn has its own traffic. Most damage wins.

Whoever's turn it is sends what they pressed at each step, and the other devices play those moves through the same rules. So every device has to work out the same numbers to the last digit: `sim.js` has its own `sin`, `exp`, `atan2` and the like, made from arithmetic and square roots. Don't call the `Math` ones there.

The host says whose turn it is. A turn is skipped after 20 seconds with no moves, so a player who pauses or wanders off doesn't hold the others up.

## Scores

Each mountain has its own high score table, for the most damage, each pack has one for its total (`rockfall-area-<pack>`), and each day's mountain has one of its own.

## Tests

- `node tests/packs.js`: checks every pack mountain can be beaten
- `node tests/daily.js`: checks the next month of Today's Mountain still passes, and warns when the list runs short
- `node tests/bot.js`: scripted players in plain Node, for tuning. One only aims, and one also steers. The steering one is simple, so it can miss a group or two on the harder mountains, but each mountain should still have a run that catches all seven
- `node tests/play.js [folder for screenshots]`: the real page at seven sizes, with keys, touch and a controller
- `node tests/online.js`: three browsers taking turns, checking that watchers see the same avalanche. Needs `peer`, or `PLAY=` the address of our server
