# Rockfall

Side by sides have left the trail and are tearing up the mountain. Drive down into them and start the biggest pile-up you can, after the crash junctions in the old Burnout games.

For 1 to 4 people, taking turns on one device or online, each on their own.

**What being a convoy means here:** you have three trucks, Rust, Slate and Ochre, and they come one at a time. Lose one over the edge and the next sets off.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small renderer in `../../assets/3d/`, which No Way Back uses too.

- `sim.js`: the rules, with no drawing in them. Driving, crashing, the explosion, what a wreck is worth and each pass's junctions are the tables at the top
- `land.js`: real heights around each pass, used for the ground far from the trail ([where it came from](../../track-credits.md#rockfalls-mountains))
- `draw.js`: the mountain, the vehicles and what comes off them
- `game.js`: input, screens, turns, playing online and the frame loop. `sound.js`: what you hear

## The rules

- A trail runs down the mountain, with a drop on one side and rock on the other, through three junctions. Pick your lane and go. The traffic doesn't start until you do
- Your truck drives itself downhill and you steer. Go over the edge and it's gone, and the next truck starts from the top
- Perched boulders never stop you. Hit one and it rolls on down ahead of you
- Catch a corner of something and it's knocked aside while you carry on. Ram one from behind with speed to spare and it shunts into the next, clearing a way to the next junction. Hit anything square on and you've crashed
- After a crash you have hardly any steering. Traffic drives into the wreckage for a few seconds, and the pile-up grows
- Each wreck is damage in dollars: $12,000 for a two-seater, $18,000 for a four-seater, $25,000 for a hauler and $90,000 for a bus. Fuel drums are $30,000, and haulers explode. Wrecks close together count for more, up to four times, and later junctions are worth more
- Wrecks cover you in oil and gas. When the meter is full and you've crashed, **ignite** it: it wrecks what's close, throws your truck at the thickest traffic and goes off again where it lands
- A wall of buses and a full car park wait at the bottom, the biggest prize for whoever gets that far

There is no chance in the rules. The same driving always gives the same run, so there is a best line on each pass to find.

| Pass | What's different |
| --- | --- |
| Imogene Pass | A wider trail and lighter traffic |
| Black Bear Pass | Snow, sharper bends and more traffic |
| Ophir Pass | The narrowest trail, and the most buses |

## Controls

| | Steer | Set off and ignite | Pause |
| --- | --- | --- | --- |
| Keyboard | A and D, or the arrows | Space | P or Escape |
| Touch | The two arrows | The round button | The button at the top |
| Controller | Left stick or arrow pad | A or RT | Menu |

M mutes and V opens the volume window.

## Playing online

Guests say they're ready in the lobby, then the host starts. Everyone drives their own truck down the same mountain at once, and sees the others'. Each has their own traffic, so nobody can take another's wrecks. Most damage wins. The host's device only passes scores and trucks around.

## Scores

Each mountain has its own high score table, for the most damage.

## Tests

- `node tests/bot.js`: scripted players in plain Node, for tuning. Good driving should reach further and score more than holding nothing, and igniting should be worth a lot
- `node tests/play.js [folder for screenshots]`: the real page at seven sizes, with keys, touch and a controller
- `node tests/online.js`: three browsers. Needs `peer`, or `PLAY=` the address of our server
