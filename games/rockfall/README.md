# Rockfall

You are a boulder. Side by sides have left the trail and are tearing up the mountain. Roll into them, send them into each other and take out as many as you can.

For 1 to 4 people, taking turns on one device or online, each on their own.

**What being a convoy means here:** the three trucks, Rust, Slate and Ochre, stayed on the trail, crawling along it in a line. You're on their side. Hit one and the meter empties.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small renderer in `../../assets/3d/`, which No Way Back uses too.

- `sim.js`: the rules, with no drawing in them. The boulder, the explosion, what a wreck is worth and the traffic's routes are the tables at the top
- `land.js`: the real ground under each mountain, and the trail on it ([where it came from](../../track-credits.md#rockfalls-mountains))
- `draw.js`: the mountain, the boulder, the side by sides and what comes off them
- `game.js`: input, screens, turns, playing online and the frame loop. `sound.js`: what you hear

## The rules

- Each pass has one packed crossing, in a bowl of ground that keeps the boulder coming back to it. The side by sides stream through it and do donuts
- The boulder starts on a trail cut into a cliff above the crossing. Lean toward the mountain or the edge to choose its spot, then let go. After 20 seconds it goes by itself. The traffic doesn't start until it does
- Boulders are perched along the way. Touch one to knock it loose, and it follows you
- **Drop** when you like, and everything you've gathered goes over with you. A ring shows where you'd come down now. Lean past the edge and you go over whether you meant to or not, and the trail gives out just past the crossing
- Go too early or too late and you miss them. Carrying on gathers more boulders but moves your landing spot along
- The cliff and the bowl are ours, not the mountain's. Once it's down, the bowl turns the boulder back toward the crossing
- A side by side it hits is wrecked and thrown. A flying wreck takes out whatever it hits hard, bumps into the rest, and anything that drives into a fresh wreck piles up too
- Loose boulders get knocked rolling, fuel drums go off when anything touches them, and haulers explode a moment after they're wrecked
- Each wreck is damage in dollars: $12,000 for a two-seater, $18,000 for a four-seater and $25,000 for a hauler. Drums are $30,000. Wrecks less than 2.5 seconds apart count for more, up to four times
- Hitting side by sides covers the boulder in oil and gas, and so do chain wrecks, a little. When the meter is full, **ignite** it: it wrecks everything close by, leaps for the thickest traffic and slams down. Leaning moves where it lands. Each ignite needs more than the last
- Once a run, a boulder that has been among them and since slowed, left the crossing or hit nothing for a few seconds can **hop** back into the thick of it
- The run ends when the last of the traffic has wrecked or driven its route. It doesn't wait for the last two or three if nothing is happening

There is no chance in the rules. The same rolling always gives the same run, so there is a best line on each mountain to find.

| Mountain | Side by sides | What's different |
| --- | --- | --- |
| Imogene Pass | 81 | A wider trail. Spokes and two rings of donuts |
| Black Bear Pass | 82 | Sharper bends. Snow, and loops that cross each other |
| Ophir Pass | 77 | The narrowest trail. A rocky bowl |

## Controls

| | Lean | Let go, drop, ignite or hop | Pause |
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

- `node tests/bot.js`: scripted players in plain Node, for tuning. Holding nothing should wreck next to nothing, and where you drop should change the score a lot
- `node tools/starts.js`: searches for when each stream of traffic sets off, so they cross without piling into each other on their own. Run it after changing a route, and copy its answer into `STARTS` in `sim.js`
- `node tests/play.js [folder for screenshots]`: the real page at seven sizes, with keys, touch and a controller
- `node tests/online.js`: three browsers. Needs `peer`, or `PLAY=` the address of our server
