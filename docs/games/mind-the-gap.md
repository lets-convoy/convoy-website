# Mind the Gap

A party platformer for 1 to 8, on one device or online. Code is in [`games/mind-the-gap/`](../../games/mind-the-gap/).

## The idea

Each round everyone picks a piece and adds it to the trail, then everyone tries to drive it. The trail fills with your friends' traps. You score by getting through, and by catching rivals. If everybody gets through, nobody scores.

**Being a convoy here** means you build the road together, and push each other into traps.

## Inspiration

A platformer that gets harder the longer you play it, because the players are the ones designing it as they go.

## How it should feel

A silly party with sabotage. Music is ukulele and fairground. A fall should be funny, and you should see who set the trap.

## How a game goes

Pick (whoever is behind goes first), place, drive, score. Picking and placing are timed. First to 15 points wins, or whoever leads after 12 rounds. Computer drivers fill empty seats. Six stages each have their own set of pieces and their own shape of road, such as out along a canyon and back over the overhang. The road is laid out afresh each day (New York time), so everyone gets the same one, and it grows with the party.

## How it works

| File | What's in it |
| --- | --- |
| `rules.js` | What's on offer, who picks first, scoring, game length |
| `pieces.js` | The pieces and where they may go |
| `trails.js` | The six stages, their colors and their pieces |
| `maps.js` | Today's map for a stage, from the date and the size of the party |
| `sim.js` | The driving: steps of 1/120 s, no chance |
| `bots.js` | Computer drivers, which plan with copies of the real physics |
| `draw.js`, `sound.js`, `share.js` | Pictures, sound, sharing |
| `game.js` | Screens, controls, camera, order of play, and all of online play |

- `state` goes `menu` or `lobby`, then `pick`, `place`, `ready`, `drive` (`pass` between turns on one phone) and `scores`.
- Online, the host deals, checks placements, runs the computers and scores. Each device drives its own truck.
- Tests and Trail Crew read `window.BAD_ROAD`.

## Change with care

- **The old name, Bad Road, is still inside:** saved keys start with `bad-road-`, and so do the globals. Keep them, and keep `games/bad-road/`.
- The driving must stay free of chance, or the computer's plans stop matching.
- Run `tests/maps.js` and `tests/check.js` after changing the driving, a piece or a shape of road. They fail if a map can't be finished.
- Raise `version` in `game.js` when messages change, and every `?v=` in `index.html` with each release.
- It has its own `assets/` folder with copies of the font, sounds and PeerJS.
- Trail Crew plays it together at Hidden Falls, by pressing `#host` and reading the join code.

## Checks

`node games/mind-the-gap/tests/check.js`, then the page tests in [the README](../../games/mind-the-gap/README.md#checks) that fit your change.
