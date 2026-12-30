# Convoy website

A small arcade of games at https://letsconvoy.dev. Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. Pushing to `main` puts it live.

- `index.html`, `style.css`, `portal.js`: the front page, with a card for each game
- `scores.html`: every game's high scores, linked from the front page when the server is there
- `privacy.html`: the privacy note, linked from the front page
- `party.html`: the frame a group's pages open in, so a voice call carries on between games
- `controller.html`: shows what a browser hears from a game controller, for finding out why one doesn't work. Nothing links to it, and it sends nothing. `node assets/tests/controller.js` checks it
- `sw.js`: keeps a copy of the pages you've opened, so they work without a connection
- `games.js`: the list of games on the front page
- `games/convoy/`: Convoy, the driving game
- `games/hold-the-pass/`: Hold the Pass, a tower defense game where you play as the mountain
- `games/mind-the-gap/`: Mind the Gap, a party game for 1 to 8 people, on one device or online
- `games/bad-road/`: the old address of Mind the Gap, which sends people to the new one
- `games/switchback/`: Switchback, a top-down drive where the trucks behind follow your exact line
- `games/last-light/`: Last Light, finding stranded trucks in the desert at night, for 1 to 4 people on a split screen or online
- `games/trail-boss/`: Trail Boss, sliding puzzles with three trucks
- `games/winch-out/`: Winch Out, a slow physics crawl with a winch, for 1 to 3 people on one screen or online
- `games/supply-line/`: Supply Line, a factory game where trucks on roads are the conveyor belts
- `games/trail-crew/`: Trail Crew, clearing old trails and upgrading a truck and camp, for 1 to 4 people
- `games/powder-day/`: Powder Day, building ski runs and racing down them, for 1 to 5 people taking turns or online
- `games/camp-kitchen/`: Camp Kitchen, a cooking rush over one campfire, for 1 to 4 people online, with a controller each on one screen, or two on one keyboard
- `games/trail-badges/`: Trail Badges, a deck building game for 1 to 4 people, on one device or online, with computer players
- `games/hot-seat/`: the old address of No Way Back, which sends people to the new one
- `games/no-way-back/`: No Way Back, a first-person 3D race for five trucks over sixteen mountain circuits, four of them real trails, on a road that falls apart, with a campaign of 20 stages for one, for 1 to 5 people online, or two on one keyboard
- `games/rockfall/`: Rockfall, where you aim and steer a boulder and let an avalanche take out side by sides, four-wheelers and dirt bikes that left the trail, on 52 mountains in sixteen packs and a new one every day, for 1 to 4 people taking turns or online
- `games/engine-test/`: not on the front page, a test of the 3D engine
- `docs/`: [a page on each game](docs/games/README.md) to read before changing it, and how the shared files and the Trail Crew hooks work
- `assets/`: what every page can use: base styles, the animated trucks (`scene.js`), driving in 3D (`3d/`), the [3D engine](assets/engine/README.md) for new games (`engine/`), the logo, the Rokkitt font (license alongside), game controllers (`pad.js`), visitor counts (`stats.js`), our server (`server.js`), high scores (`scores.js`), playing online (`together.js`, and `drivers.js` for races), the end screen (`end.js`), playing offline (`offline.js`), the moves between pages (`travel.js`), background music and the volume window (`music.js`, with the songs in `music/`) and the sound recordings. Music and sounds are all public domain, with sources in `music-credits.md` and `sounds-credits.md`

## Adding a game

1. Put it in its own folder, `games/<folder>/`, with an `index.html` that works when opened directly and a 4:3 `picture.png` for its card (640 × 480).
2. Add it to `games.js`.
3. Write its page in [`docs/games/`](docs/games/README.md).

Every game should:

- Use relative paths, and leave the other games' folders alone. Changing a file in `assets/` changes every page that uses it.
- Link back to the front page (`../../index.html`).
- Load `../../assets/travel.css` and `../../assets/travel.js` first in the `<head>`, for the moves between pages. See [Moving between pages](#moving-between-pages).
- Start its saved keys (`localStorage`) with its own name. Every game shares one store.
- Work with a keyboard and by touch, and have a mute button.
- Have background music, and a Volume button on its pause screen. See [Music and volume](#music-and-volume).
- Be counted. See [Counting visits](#counting-visits).
- Use Escape only to pause or leave full screen, never to quit.

To let your game open and level up a Trail Crew campsite, see [docs/trail-crew-hooks.md](docs/trail-crew-hooks.md).

## Moving between pages

`assets/travel.js` and `travel.css` animate going from one page to another, with the browser's own view transitions between documents. Opening a game grows its picture from the front page into the game, and leaving shrinks it back into its card. Between any other two pages, the trucks drive across and the next page shows through their dust: to the right going in, to the left coming back.

A page needs only the two lines in its `<head>`. The script can't move to the end of the page, because it has to be there before the page is first drawn. Browsers without this, pages opened straight from a folder, and people who ask for less motion simply get the next page.

`node assets/tests/travel.js` checks it from every game (needs Playwright).

## Music and volume

`assets/music.js` plays each game's background music, and adds a Volume window with a slider for music and one for effects. Both are saved as `sound-music` and `sound-effects`, which every game shares. **A game must work the same without the file.** `CLAUDE.md` explains how to choose, find and prepare music.

To add it to a game:

1. Give the game a line in `GAMES`, at the top of `music.js`, with at least three tracks. The first one plays first.
2. Load `../../assets/music.css`, and `../../assets/music.js` before the game's `sound.js`.
3. In `sound.js`, connect the last thing to the mixer instead of the speakers:

       limit.connect(window.CONVOY_MUSIC ? CONVOY_MUSIC.effects(ctx) : ctx.destination);

4. In `game.js`, say when to play:

       if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
         game: 'last-light', muted: SOUND.muted, mute: toggleSound, pause: pause,
         level: function () { return state === 'playing' ? 1 : state === 'over' ? 0.5 : 0; } // 0 when paused, or on the start screen.
       });

   Two more are optional. `pace` returns how fast to play, from about 0.95 to 1.2, as in Powder Day. `hurry` returns true while time is nearly up, and plays the `hurry` track from the game's line in `GAMES`, as in Camp Kitchen.

5. Put a button with `data-volume` on the pause screen. It opens the window by itself, and so does V. Mention V beside the other keys.

`pad.js` already handles controllers. A game that reads them itself asks `CONVOY_MUSIC.pad(i)` and `CONVOY_MUSIC.move(way)` first, as Hold the Pass does. If something else can cover the game, `ready` says when V should do nothing.

`node assets/tests/music.js [folder]` checks all this in every game (needs Playwright). It can't tell whether music sounds right, so listen to it.

### Laura Radio

Every Volume window has a **Laura Radio** button, which swaps the game's music for Spotify. Paste the link to a Spotify Jam and the game's music stops. It works like a friend's car radio: online, the host's link goes to the people in their game and nobody else (though one of them could pass it on), and a small button at the top of the lobby and pause screens tells them it's on. With a Jam, the game never plays Spotify itself or uses its API, because [Spotify's rules](https://developer.spotify.com/policy) don't allow that in a game. Joining a Jam from somewhere else takes Spotify Premium.

The same box takes a share link from a [Soundspan](https://github.com/soundspan/soundspan) server, and this one the game plays itself. The host makes the link in Soundspan (for a playlist, an album or a song), pastes it, and picks what plays. Friends press **Tune in** and hear the same song at about the same place. Nobody's password goes near the game, but anyone with the link can play and download those songs, so give it an end date in Soundspan.

The server has to use `https` and allow this site: set `ALLOWED_ORIGINS` to include `https://letsconvoy.dev` (keep whatever is already listed) and restart it. Never put a real server address or share link in this repo.

Friends who meet on the front page get a **Laura Radio** button there too, in Play together. Whatever the host puts on stays on as the group goes from game to game. A Jam carries on by itself. A station picks up where it was, though a phone may want one tap after a new page.

While the radio is on, the sound button in each game shows a radio instead of a speaker. That works for a button with the id `mute` (or `game-mute`) and an `svg` inside it.

It needs nothing from a game that has the Volume window: `together.js` sends the link with its heartbeat. `node assets/tests/radio.js` checks it.

## High scores

`assets/scores.js` adds a High scores button to a game's end screen. The scores live on [our server](https://github.com/lets-convoy/convoy-scores), which tells apart the ones it followed live from the ones played offline. **A game must work the same without the server or the file.** A score made without a connection waits in the browser, and is sent the next time any page opens with one.

To add it to a game, give it a table in that repository's `boards.json`, load `scores.css`, and load `server.js` and `scores.js` before the game. Its end screen needs a row of buttons called `#share`. Then:

    SCORES.start({ board: 'last-light', read: function () { return s.score; } });  // a run begins
    SCORES.finish(s.score);                                                        // it's over
    SCORES.drop();                                                                 // it was left

The top of `scores.js` explains timed games and saved ones. `node assets/tests/scores.js` plays games to the end against a real server (needs Playwright).

The same server keeps No Way Back's replays, each under a short code. The game's README explains them.

## Playing online and the end screen

The front page has a Play together button: host a group or type a code, then the host picks a game and everyone's page follows, from game to game, with the same code. `node assets/tests/group.js` takes three browsers through all of it (needs Playwright and `peer`).

A group can also talk and type, with a call that carries on between games ([how](docs/shared-files.md#voice-and-chat-the-shell)).

Shared files save each game from writing these again: `assets/together.js` for hosting, joining, the lobby and the group, and `assets/end.js` for the recap, sharing and high scores. A third, `assets/drivers.js`, is for games where everyone drives at once. [docs/shared-files.md](docs/shared-files.md) explains them, and which games use them.

## Playing offline

`sw.js` keeps a copy of each page you open and its files. The internet always comes first, so there's nothing to update or clear when the site changes. Every page loads `assets/offline.js`, last. Name anything a game loads later, such as the sounds, in its `data-keep`, with spaces between them. It's off on localhost. `node assets/tests/offline.js` opens every game, takes the website away and plays them again.

## Counting visits

`assets/stats.js` counts visits and how games go, using [Umami](https://github.com/umami-software/umami) on our own server. The aim is to find out where real people stop playing. It only counts on letsconvoy.dev, never in a local copy, and games must work the same without it.

On top of page views, games send these events. Use the same names in every game, so they can be compared:

| Event | When | Details |
| --- | --- | --- |
| `game-started` | A run begins, "Drive again" included | `level` it starts at. Where a game has them, `map`, `players`, and `resumed` if it carries on from a save or after a win |
| `level-reached` | A new level begins in the same run | `level`, and `map` |
| `run-ended` | A run is over, once per run | `how`: `won`, `lost`, `left` or `restarted`. `level`, and `minutes` it was on screen. Then what the game adds, listed below |
| `shared` | A Share button is pressed | `what`: `text` or `picture` |
| `played-online` | An online game starts, sent by each player. In Trail Crew, also when the host's crew grows | `players`: how many |
| `upgraded` | An upgrade is chosen or bought, in Last Light and Trail Crew | `what` |
| `camp-started`, `camp-done`, `camp-left` | A campsite's level is opened, met or given up, in Trail Crew's long version | `camp`, `level` |

Every event also carries `input`: `touch`, `keyboard` or `controller`, and `game`: its name, such as `Hold the Pass`. `stats.js` works the name out from the folder, so games don't send it. Umami's funnels need it, because they can't tell which page an event came from. Pages that count levels their own way have their own names: `Trail Crew (long)` and `Supply Line (together)`. Games that Trail Crew opens in a frame are `Convoy (in Trail Crew)` and so on, carry `inside`: `trail-crew`, and don't count as visits. Events from before the end of December 2026 have no `game`.

**Heatmaps are of the front page only.** `HEATMAP` at the top of `stats.js` is the share of its visits that send where people press and how far they scroll: 1 is all of them, 0 turns it off. Heatmaps also have to be on for the website in Umami. `privacy.html` says so by itself while it's above 0. Ask the owner before recording anything more. We don't use Umami's own recorder: it sends whole addresses, join codes included. Its replays also leave a game's canvas blank, so they would show an empty box where the game is.

What a level is, and what else `run-ended` says:

| Game | A level is | Also |
| --- | --- | --- |
| Convoy | A level | `through` it (0 to 100, in tens), and `by`: what it was lost to |
| Hold the Pass | A convoy sent up the mountain | |
| Mind the Gap | A round | |
| Switchback | A road | `through`, `home`: trucks left, and `by`: how the last lost one went |
| Last Light | A night, alone or as a crew. Surviving it is a win | `home`: trucks towed home |
| Trail Boss | A puzzle | `hints`, and `extra` moves over the fewest |
| Winch Out | A trail | `through`, `rewinds`, and `by`: `rolled`, if they gave up after a roll |
| Supply Line | A piece of land | |
| Trail Crew, quick | A tenth of the trails | |
| Trail Crew, long | A map | `through` the newest map |
| Powder Day | A round | |
| Camp Kitchen | A convoy of three trucks | |
| Trail Badges | A round | |
| No Way Back | A stage, numbered as in `stages.js`. In Today's race, 1 to 4, and in the campaign, 1 to 20 | `map`: `daily` in Today's race, `campaign` in the campaign. `game-started` and `level-reached` have it too |
| Rockfall | A mountain: 1 to 5 for the first pack’s passes, 6 for the day's own, then 7 to 53 for the other packs' in order. Finishing a run is a win | `wrecked`: share of the side by sides, 0 to 100 in tens |

How hard is level 12? Compare runs that ended there with runs that got there: `level-reached` 12 plus `game-started` 12. A run can end without `run-ended`, if a phone closes the page in the background, so the two never match exactly.

To add it to a game, load `../../assets/stats.js` before the game's own files. Then put this in `game.js`. Ad blockers can remove the file, so games never call it directly:

    // Anonymous counts, to learn where people stop. See the README.
    function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }

    stats('start', { level: 1 }, function () { return { through: 40 }; }); // When play begins. The function is asked for details when the run ends.
    stats('reach', { level: 2 });                                         // At each new level. Repeats are ignored.
    stats('end', 'lost', { by: 'rock' });                                 // Or 'won', 'left' for going back to the menu, 'restarted'.
    stats('event', 'upgraded', { what: 'bed' });                          // Anything else.

`stats.js` does the rest: it ends a run when the page closes or a new one starts, times it, and counts presses of `#share-text` and `#share-picture`. Umami lists each detail separately, so send few, with few different values: fixed names and small whole numbers.

**Never send anything a player typed, a name or a join code.** `stats.js` already leaves everything after `?` and `#` out of the address. If you count something new, update `privacy.html` too.

`node assets/tests/stats.js` checks all this against a pretend server, and `node assets/tests/stats-games.js [folder]` plays every game in `games.js` and fails if one isn't counted (both need Playwright). To leave your own visits out, press "Don't count me" on the privacy page, once on each device.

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
