# Winch Out

A slow side-view crawl over ledges, mud and boulders, for 1 to 3. Code is in [`games/winch-out/`](../../games/winch-out/).

## The idea

Get three trucks past the flag without rolling one, using gas, brake and a winch cable on each.

**Being a convoy here** means winching each other up. Together, one anchors while another climbs, then they swap.

## Inspiration

Getting through a trail without rolling or wrecking your truck, where it takes everyone's truck to help everyone through.

## How it should feel

A slow, stubborn crawl. Banjo, blues and saloon. Patience should beat speed, and a roll should be easy to understand. Rewind lets you try again.

## How a game goes

Six trails. Rust climbs best, Slate is the best anchor, and Ochre is top-heavy with only its back wheels driving. Each trail scores for the trucks, the time and not rewinding.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | Our own physics and the rules, in meters, kilograms and seconds, y up |
| `trails.js` | Trails built from a few pieces, with tips |
| `crew.js` | Who is in which truck, and how a run travels between devices |
| `draw.js` | Everything on the canvas |
| `game.js` | Input, screens, camera, loop, one screen and online |

- Steps are 1/240 s with nothing random. Every force is a "row" with a limit on how hard it may push, which is why a cable stalls or slips instead of exploding.
- Online, **the host runs the only real physics**, because a cable joins two trucks. Guests run ahead from the host's last state with their own pedals.
- `state` includes `menu`, `choose`, `lobby`, `playing`, `rolled`, `paused` and `over`.
- Tests and Trail Crew read `window.WINCH_GAME`. Saved keys start with `winch-out-`.

## Change with care

- What each truck can climb alone is measured by `tests/limits.js` and written in `trails.js`. Obstacles are built just past it, so a change to the physics can make a trail trivial or impossible.
- Alone, one cable per truck is enough. Together, an anchoring truck keeps its own winch, or that player would be stuck watching.
- Rewinding never gives back time.

## Checks

`node games/winch-out/tests/check.js` drives every trail without a page. [The README](../../games/winch-out/README.md#checks) lists the rest.
