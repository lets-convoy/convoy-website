# Last Light

Night rescue driving in the desert, for 1 to 4. Code is in [`games/last-light/`](../../games/last-light/).

## The idea

Eight trucks are stranded in the dark. Find them with your headlights, tow them home, and don't run dry. Bring everyone back and the sun comes up, and the next night is farther out.

**Being a convoy here** means towing each other home. Together it's a search party that shares fuel and lights the way.

## Inspiration

A rescue: trucks have broken down in the night, and you search them out and bring them back to camp.

## How it should feel

Alone in the desert at night, so soft, lonely guitar, with nothing that thumps or clinks. The dark is the game: clues (tracks, hazard lights, flares, masts, reflectors, the camp's glow) should be quiet but readable. The other drivers are grateful when you turn up.

## How a game goes

Follow tracks out, hook up to three trucks, get back before the fuel runs out. Each truck home adds a string of lights to camp and one upgrade.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The rules for one truck. Deserts, distances, trucks and upgrades are tables at the top |
| `crew.js` | Rules for two to four, on top of `sim.js`, and what's sent online |
| `party.js` | Split screen and online play, lobby and messages |
| `draw.js` | Desert, trucks and light |
| `game.js` | Input, screens, tips and the loop for one player |
| `sound.js`, `share.js` | Adapted from Hold the Pass |

- Camp is at 0, 0. A truck is about 46 units long and 1,000 units is a mile. Steps are 1/60 s.
- The same seed always lays the same desert. A square of it is only made when someone gets near.
- A crew shares one `Sim`: each player's truck is swapped in to be driven, so it drives the same as alone.
- Light is made by drawing the desert fully lit, then covering it with a dark layer with the light cut out.
- Tests and Trail Crew read `window.LIGHT_GAME`. Saved keys start with `last-light-`.

## Change with care

- Change one-player behaviour in `sim.js` and check the crew too, because it runs the same code.
- Tire tracks keep rocks off them, so there's always a way through.
- Online messages say how things stand, not what just happened, so a lost one does no harm. Raise `version` in `party.js` when they change.
- High scores are for one player only.

## Checks

See [the README's table](../../games/last-light/README.md#checks). `rules.js` and `bots.js` run without a browser.
