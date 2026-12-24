# Convoy website

A small arcade of games at https://letsconvoy.dev. Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. Pushing to `main` puts it live.

- `index.html`, `style.css`, `portal.js`: the front page, with a card for each game
- `games.js`: the list of games on the front page
- `games/convoy/`: Convoy, the driving game
- `games/hold-the-pass/`: Hold the Pass, a tower defense game where you play as the mountain
- `games/mind-the-gap/`: Mind the Gap, a party game for 1 to 4 people, on one device or online
- `games/bad-road/`: the old address of Mind the Gap, which sends people to the new one
- `games/switchback/`: Switchback, a top-down drive where the trucks behind follow your exact line
- `games/last-light/`: Last Light, finding stranded trucks in the desert at night
- `games/trail-boss/`: Trail Boss, sliding puzzles with three trucks
- `games/winch-out/`: Winch Out, a slow physics crawl with a winch
- `games/supply-line/`: Supply Line, a factory game where trucks on roads are the conveyor belts
- `games/trail-crew/`: Trail Crew, clearing old trails and upgrading a truck and camp, for 1 to 4 people
- `assets/`: what every page can use: base styles, the animated trucks (`scene.js`), the logo, the Rokkitt font (license alongside), game controllers (`pad.js`) and the sound recordings, all public domain, with sources in `sounds-credits.md`

## Adding a game

1. Put it in its own folder, `games/<folder>/`, with an `index.html` that works when opened directly and a 4:3 `picture.png` for its card (640 × 480).
2. Add it to `games.js`.

Every game should:

- Use relative paths, and leave the other games' folders alone. Changing a file in `assets/` changes every page that uses it.
- Link back to the front page (`../../index.html`).
- Start its saved keys (`localStorage`) with its own name. Every game shares one store.
- Work with a keyboard and by touch, and have a mute button.
- Use Escape only to pause or leave full screen, never to quit.

## Convoy

In `games/convoy/`:

- `index.html`, `style.css`: its start page and the game's screens
- `game.js`: the game
- `share.js`: the end screen's Share buttons, which make the emoji recap and the picture
- `sound.js`: the game's sound, using the recordings in `assets/sounds.js`
- `tests/pad.js`: plays the front page and the game with a pretend controller (needs Playwright): `node games/convoy/tests/pad.js [folder for pictures]`
- `levels/`: the 50 levels, one file per region, then `expedition.js` for the hard ones. See `levels/README.md` to add more

| | Keyboard | Touch | Controller |
| --- | --- | --- | --- |
| Steer | W S or up and down | Drag | Left stick or arrow pad |
| Brake, gas | A D or left and right | | Left stick or arrow pad |
| Jump | Space | Tap right, or Jump | A |
| Boost | Shift or E | Boost | X or right trigger |
| Honk | H | Tap left, or Honk | B |
| Pause | P or Escape | Pause | Menu |

On a controller, the stick moves between buttons on every screen, A presses and B goes back. The names on screen follow the controller: Xbox, PlayStation or Nintendo.
