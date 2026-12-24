# Convoy website

A small arcade of games at https://letsconvoy.dev. Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. Pushing to `main` puts it live.

- `index.html`, `style.css`, `portal.js`: the front page, with a card for each game
- `privacy.html`: the privacy note, linked from the front page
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
- `assets/`: what every page can use: base styles, the animated trucks (`scene.js`), the logo, the Rokkitt font (license alongside), game controllers (`pad.js`), visitor counts (`stats.js`) and the sound recordings, all public domain, with sources in `sounds-credits.md`

## Adding a game

1. Put it in its own folder, `games/<folder>/`, with an `index.html` that works when opened directly and a 4:3 `picture.png` for its card (640 × 480).
2. Add it to `games.js`.

Every game should:

- Use relative paths, and leave the other games' folders alone. Changing a file in `assets/` changes every page that uses it.
- Link back to the front page (`../../index.html`).
- Start its saved keys (`localStorage`) with its own name. Every game shares one store.
- Work with a keyboard and by touch, and have a mute button.
- Use Escape only to pause or leave full screen, never to quit.

To let your game open and level up a Trail Crew campsite, see [docs/trail-crew-hooks.md](docs/trail-crew-hooks.md).

## Counting visits

`assets/stats.js` counts visits and how games go, using [Umami](https://github.com/umami-software/umami) on our own server. The aim is to find out where real people stop playing. It only counts on letsconvoy.dev, never in a local copy, and games must work the same without it.

On top of page views, games send these events. Use the same names in every game, so they can be compared:

| Event | When | Details |
| --- | --- | --- |
| `game-started` | A run begins, "Drive again" included | `level` it starts at |
| `level-reached` | A new level begins in the same run | `level` |
| `run-ended` | A run is over, once per run | `how`: `won`, `lost`, `left` or `restarted`. `level`, `through` (how far into the level, 0 to 100 in tens) and, if lost, `by` (what to) |
| `shared` | A Share button is pressed | `what`: `text` or `picture` |
| `played-online` | An online game starts, sent by each player | `players`: how many |

Every event also carries `input`: `touch`, `keyboard` or `controller`. The page's address says which game it was, so games don't send their name.

How hard is level 12? Compare runs that ended there with runs that got there: `level-reached` 12 plus `game-started` 12. A run can end without `run-ended`, if a phone closes the page in the background, so the two never match exactly.

To add it to a game, load `../../assets/stats.js` before the game, and send events like this. Ad blockers can remove the file, so always check it's there:

    if (window.CONVOY_STATS) window.CONVOY_STATS.event('game-started', { level: 1 });

**Never send anything a player typed, a name or a join code.** `stats.js` already leaves everything after `?` and `#` out of the address. If you count something new, update `privacy.html` too.

`node assets/tests/stats.js` checks all this against a pretend server (needs Playwright). To leave your own visits out, press "Don't count me" on the privacy page, once on each device.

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
