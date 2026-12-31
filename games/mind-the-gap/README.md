# Mind the Gap

A party platformer with the Convoy trucks. Each round everyone picks a piece and adds it to the trail, then everyone tries to drive it. For 1 to 8 people on one computer or phone, with computer drivers to fill the seats. Plain HTML, CSS and JavaScript with no build step: open `index.html`.

- `rules.js`: what is on offer, who picks first, scoring, how long a game lasts
- `pieces.js`: the pieces, where they may go, and what they add to the trail
- `trails.js`: the stages: each one's shape of road, colors and pieces
- `maps.js`: today's maps, made from the date and the size of the party
- `sim.js`: the driving. Steps of 1/120 s, and nothing random, so the same inputs always give the same run
- `bots.js`: the computer drivers. They plan with copies of the real physics, then sometimes fluff a jump. The same planner tells whether a trail can still be finished
- `draw.js`: all the pictures
- `game.js`: the screens, controls, camera and the order of play
- Online play is in `game.js`, under "Playing online". Hosting and joining are in `../../assets/together.js`
- `sound.js`, `share.js`: sound, and the end screen's Share buttons
- `assets/`: font and sounds, copied from the main game so this folder stands alone, and PeerJS 1.5.5 (MIT license alongside). Sources are in `assets/sounds-credits.md`

## Scoring

Finishing is worth 3, being first through 1 more, and each rival your trap catches 1. Nobody scores if everybody gets through. First to 15 wins, or whoever leads after 12 rounds. A rival who falls within 2.5 seconds of touching your mud, elk or spring, or being pushed by your eagle, counts as caught. Falling off an eagle's back doesn't.

An eagle’s back is four cells long, longer than its nest (`back` in `pieces.js`), and it holds a truck’s wheels: driving does nothing up there, and a jump gets you off.

## Dynamite

The more pieces are on the trail, the more dynamite is on offer: a stick from 8 pieces, two from 14 and three from 20, though a trap and a helper always keep their places. From 16, one stick is a big bomb that clears 7 × 7 squares instead of 3 × 3. The numbers are `CROWDED` and `PACKED` in `rules.js`. A blocked trail always brings dynamite.

## Controls

| | Keyboard | Controller |
| --- | --- | --- |
| Drive, move a piece, choose | WASD, arrows | Stick or D-pad |
| Jump, place, press | Space | A (bottom button) |
| Pause | P | Menu |
| Back | The Back button | B (right button) |

The help screen lists the rest, including turning a piece, the horn and the other players' keys. Phones and tablets get touch buttons. The words on screen follow whatever was used last, with Xbox, PlayStation or Nintendo names. On a Nintendo controller the same positions work, so the bottom button is B.

With a controller each, everyone drives their own truck, on tablets and phones too. With one controller between them on a phone, people take turns. Plugging one in mid-game gives it to whoever lost theirs, or to someone without one. Unplugging one pauses the game, except online, where it only says so. Typing a join code still needs a keyboard or the screen.

Browsers hide a controller until one of its buttons is pressed. They also don't count that press as a tap, so sound, full screen and sharing may wait for a real click, key or touch.

## Stages

Six, in `trails.js`. Each has its own shape of road, laid out afresh every day (New York time) by `maps.js`, so everyone playing that day gets the same roads. The host's day and party size decide the map online.

| Stage | The road |
| --- | --- |
| Broken Bridge | Over the old deck, off the end, and back underneath it |
| Red Canyon | Out along the floor, up the far wall, and back over the top of the overhang |
| Snowfields | Ice floes under low roofs |
| Night Run | Three roads, one above another |
| Imperial Sand Dunes | Humps, long jumps and mesas |
| River Valley | Up and over one mountain after another |

The road grows with the party (`SIZES` in `maps.js`: up to 3 drivers, 5, 7 and 8), and so does the time to finish. A party of six or more is offered two more pieces than it has drivers, and it takes more pieces on a longer road before dynamite piles up. A jump manages a gap of about five cells and a step up of two, so keep shapes inside that. A stage's `goal` is a box, not a line, since some roads come back the way they went.

To check a shape, run `node tests/maps.js [days]`, which drives every stage at every size for that many days from today, then `node tests/check.js 3 normal "Its Name"`, which plays test games. To add a stage, add a shape to `maps.js` and an entry to `trails.js` (and a theme if it needs one).

Each stage has its own set of pieces, in `BAD_ROAD_KITS` in `trails.js`: names, looks, how often they turn up and what they do. The computer's drivers plan with the same physics, so they allow for all of it.

## Trucks and colors

Four trucks and eight colors, listed at the top of `draw.js`. A driver is named after their color, so no two drivers can share one, though any number can drive the same truck. A person's color is locked to everyone else. A computer's can be taken, and it gets the old one in exchange. Online, the host settles it.

## Online play

One device hosts, and up to seven others join with a link (`#join-CODE`) or the code. They connect directly over WebRTC. Our own server introduces them and relays for them, or, if it's down, PeerJS's free public service does, along with the public STUN and TURN servers in PeerJS's defaults.

The host deals, checks placements, runs the computer drivers and keeps score. Each device drives its own truck and reports its position 20 times a second, so nobody's controls lag. If a guest leaves, a computer takes over. If the host leaves, the game ends, and everyone follows them or waits for them. The next round starts by itself after 20 seconds. Raise `version` at the top of `game.js` whenever the messages change.

A phone loses its line to PeerJS while the host is in another app, usually sending the link. So a friend's device keeps trying for ten minutes, and the host reconnects under the same code on return, even after a reload.

A friend whose line to the host drops tries again by itself for ten minutes, and gets their seat back: at once while pieces are being picked, or at the next round. A device that was frozen (a debugger, or a computer asleep) does not blame the others for the silence. A host who leaves in the middle of a game takes everyone to the front page, to pick another. One who leaves the lobby ends the group, and says so.

Raise every `?v=` number in `index.html` with each release. Open copies look for a higher number when they open, return to the menu or meet another version, and then reload themselves.

People have 20 seconds to pick and 30 to place (`PICK` and `PLACE` in `rules.js`). When time runs out a piece is picked at random, or goes down where it's held, or is skipped if it can't go there.

## Checks

- `node tests/check.js [games] [easy|normal|hard]` plays whole games without a screen, and fails if any trail can't be finished bare. Run it after changing the driving, a trail or a piece.
- `node tests/play.js <desktop|two|upright|sideways> [folder]` plays the real page in a browser (needs Playwright), and saves pictures if given a folder.
- `node tests/stages.js [folder]` chooses and starts every stage.
- `node tests/dropped.js` loses messages and connections at bad moments, and checks everyone still gets into the game.
- `node tests/ways.js` checks what each stage's pieces do to a truck.
- `node tests/moved.js` checks that links to the old address still work.
- `node tests/pad.js [folder] [alone|two|phone|online]` plays with pretend controllers. The online part needs `npm install peer`.
- `node tests/honk.js [folder]` honks by key and by touch.
- `node tests/help.js [folder]` opens the help everywhere it's offered.
- `node tests/trucks.js [folder]` checks choosing trucks and colors.
- `node tests/timer.js [folder]` checks the countdowns, and placing pieces in the air.
- `node tests/joining.js` checks joining while the host is away, reloading or offline (`PUBLIC=1` as below).
- `node tests/online.js [folder]` plays online with three browser sessions and a local PeerJS server (needs `npm install peer`). `PUBLIC=1` uses the public service, and `PLAY=http://localhost:8099 PORT=8123` our own from the convoy-scores repository.
- `node tests/speed.js [slowdown]` times it with the processor slowed down.

The game used to be called Bad Road. Saved settings still start with `bad-road-`, so nobody lost theirs, and online play and the code still use the old name inside. `games/bad-road/` sends old links here.
