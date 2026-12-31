# Pop-Up Pass (demo)

A first try at an idea, to see how it plays and whether a pop-up paper look runs well on phones. It isn't on the front page.

You are the mountain. Tap a crease to fold a peak up out of the page. The convoy drives itself to your summit and steers round what it can see. Hold it off until dark (60 seconds). A peak that stands up under a truck tips it off the page. Two peaks stand at once, each falls flat by itself, and one way through always stays open. "Two on one phone" gives a second person the brake.

## How it's built

`sim.js` holds the rules and numbers, `draw.js` the page and `game.js` the screens. `papercraft/` is three files from [papercraft](https://github.com/xikhar/papercraft) by xikhar (MIT, licence alongside): paper materials, hinges, soft shadows and the lens blur. three.js 0.187.0 loads from jsDelivr, so unlike the other games it needs a connection, and a web server (`python3 -m http.server`), not a double click.

## What a full game would still need

Online play, music, visit counts, the shared end screen, a sideways phone layout, a card and a page in `docs/games/`.

## Checks

`node games/pop-up-pass/tests/balance.js` plays many games against the computer drivers. A decent scripted mountain wins about half.
