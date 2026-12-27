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

- A run has two parts. First lean left or right to choose where the boulder waits, then let go. After 20 seconds it goes by itself
- Leaning turns the boulder, but doesn't speed it up. Only the slope does that
- A side by side it hits is wrecked and thrown. A flying wreck takes out whatever it hits, and anything that drives into a wreck piles up too
- Each wreck is damage in dollars: $12,000 for a two-seater, $18,000 for a four-seater and $25,000 for a hauler. Wrecks less than 3.5 seconds apart count for more, up to four times
- Wrecks also fill the meter: 5 the first time, then 7, 9, and so on. When it's full, blow up. That wrecks everything close by, throws the boulder back into the air and lets you steer it hard for a few seconds. It works even after the boulder has stopped
- A boulder that stops stays where it is. Side by sides still drive into it
- The run ends when the last of the traffic has wrecked or driven its route

There is no chance in the rules. The same rolling always gives the same run, so there is a best line on each mountain to find.

| Mountain | Side by sides | What's different |
| --- | --- | --- |
| Imogene Pass | 56 | A wide valley |
| Black Bear Pass | 54 | Snow, and hills half again as steep |
| Ophir Pass | 54 | A rocky bowl |

## Controls

| | Lean | Let go, or blow up | Pause |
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

- `node tests/bot.js`: scripted players in plain Node, for tuning. Holding nothing should wreck next to nothing, and a good player should get about half
- `node tests/play.js [folder for screenshots]`: the real page at seven sizes, with keys, touch and a controller
- `node tests/online.js`: three browsers. Needs `peer`, or `PLAY=` the address of our server
