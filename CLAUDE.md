# Convoy website

A small arcade of off-road games at https://letsconvoy.dev. Plain HTML, CSS and JavaScript, with no build step, framework or packages. Read `README.md` first for the layout and the rules for adding a game. This file covers what that doesn't: the look, and what we learned making the games.

**Working on one game? Read its page in `docs/games/` first.** It gives the game's idea, the feel it's going for, how the code fits together and what's easy to break, so you don't need to read the whole project. Then go to the game's own `README.md` for the full rules and tests. Update the page when what it says changes.

**Pushing to `main` puts it live, and this repo is public.** Work on a branch, and merge when the owner says so. Never commit private details.

**Building something? Get the detailed guidelines first, if you have access.** They're in a private repository, `lets-convoy/build-guidelines`, with the steps, numbers and reasons behind the rules here. Check with `gh repo view lets-convoy/build-guidelines`. If that works, clone it beside this repository, not inside it, or pull if it's already there, and start with its README:

    gh repo clone lets-convoy/build-guidelines ../build-guidelines
    git -C ../build-guidelines pull

If you don't have access, carry on without it: this file, `README.md` and `docs/` are enough. Never copy anything from it into this repository, a commit or a pull request.

## The idea

Trucks travel together, and you get all of them home. Usually it's three, driven by one person. When people play together, each has their own. Every game keeps the trucks, the trails and the look, and changes what you do. A new game needs its own answer to "what does being a convoy mean here?": following your exact line, towing each other, being pushed into a trap, or being the mountain that stops them.

Trails, stages and mountains are named after real off-road places or sound like them. The tone is warm and dry. Losing a truck is a comic tumble, never gory.

## The look

Everything comes from `assets/convoy-logo.svg`: three trucks climbing a mountain pass, drawn as flat shapes like an old national park poster. When unsure, open the logo and match it.

| Color | Used for |
| --- | --- |
| `#F3E6CB` cream | Sky, page background, panels |
| `#FBF6EA` pale | Outlines, truck windows, sun, cards |
| `#22333F` night | Text, borders, main buttons, nearest mountains |
| `#111B22` | Tires and the darkest details |
| `#3C5361` slate | Middle mountains, quieter text |
| `#8FA3AB` mist | Farthest mountains, metal, wheel spokes |
| `#E0A23A` ochre | Trail surface, highlights |
| `#C98529` | Lower ground |
| `#A9672F` rust | Trail edge, focus rings, scores |

Red (`#A3352A`) is for danger, plus small props that are red in real life, such as flags and fuel cans.

- **Flat color only.** No gradients, blurs, soft shadows or textures on objects. The one exception is light and weather, such as headlights, darkness and fog. Depth comes from layers: far mountains pale, near ones dark, then two or three bands of ground. No Way Back adds real light and shadows in its own renderer, with the same palette and outlines: see "The look folder" in its README.
- **One outline.** Every solid object has the same thin pale outline: trucks, rocks, trees, animals, cans, signs. Sky, mountains, ground, water and holes have none. Use the `outlined(paint)` helper in a game's `draw.js` (in `game.js` for Convoy). It draws the shape twice, so the outline sits around the whole object and stays the same width at any scale. Never outline shapes by hand. That is how some ended up with outlines and others without.
- **On snow** the pale outline disappears, so it turns blue-gray (`#7390A0`).
- **The trucks** are Rust (a short jeep), Slate (a long wagon) and Ochre (a dark pickup with an ochre rack). Keep their shapes and colors so people know them from game to game. A game can add trucks, such as Switchback's long flatbed, and the party games let players choose a truck and color, but never the same color twice. The original art is in `assets/scene.js`.
- **Other landscapes** are recolors of the same layers, not new styles. `games/convoy/levels/themes.js` has ten, including red rock, snow, dunes and night. Start from those.
- **Type** is Rokkitt, a slab serif, from `assets/`: 800 for titles, 500 to 700 for the rest. Sentence case.
- **Panels and buttons** have rounded corners and a thick night-colored border. Main buttons are filled, others outlined. In a night game, swap it: dark panels with a cream border. Icons are simple inline SVGs, not emoji. Emoji are only for shared results.
- **Motion** is small and physical: bouncing suspension, dust, a tow rope going tight. Calm it when `prefers-reduced-motion` is set. Moves between pages take under a second, and never make anyone wait for them (`assets/travel.js`).
- **Light at night:** draw the scene fully lit, then cover it with a dark canvas that has the light cut out. Outlines then show only where light falls. Soft glows with one crisp headlight edge look better than stepped rings.
- **Things act the way they look.** A bear that only nudged a truck felt wrong, so now it wrecks it. New art for a stage isn't enough: its pieces should behave differently too.

## How a game is built

Copy the structure of `games/hold-the-pass/`. Most later games did. Don't copy Convoy's: it came first, and keeps everything in one file with unseeded chance and uneven time steps.

- `sim.js` holds the rules, with no drawing and no page access, and its tuning in tables at the top. `draw.js` draws. `game.js` handles input, screens and the frame loop. `sound.js` is adapted per game. The end screen, sharing and online play come from shared files, below.
- Run physics in small fixed steps, and keep chance out of the physics. Where a game needs surprises, use a seeded random number. The same input then gives the same run, so scripts can play the game, hints and computer players can use the real rules, and bugs can be repeated.
- Expose a small `window.<NAME>_GAME` object so tests can see the state.
- Limit the canvas to a pixel ratio of 2. If a phone can't keep up, draw fewer pixels. Many small outlined objects are slow, so draw them once to a spare canvas and reuse the picture.
- Pause and go quiet when the page is hidden. A game with no clock only needs to go quiet.
- `localStorage` can be blocked, so wrap it in `try`, and also keep a copy in memory, or the end screen forgets what was just earned. If a game is renamed, keep its old keys and leave a page at the old address that sends people on.
- Time everything with the game's own clock, drawing and delays included. Mixing in real time made boulders vanish at 2x speed, and a `setTimeout` could lock a game that was paused at the wrong moment.
- Work out any number shown in two places with one function.
- In `games.js`, `best` shows the highest saved number. Leave it out if lower is better, such as a time.

## Shared files

`docs/shared-files.md` explains what's in `assets/` and how to use it. **Read it before adding online play, an end screen, sharing or high scores to a game, and before changing anything in `assets/`.**

- `assets/together.js`: hosting, join codes, invite links, the lobby, Ready and the countdown, people leaving and coming back, and groups that go from game to game with one code. It also lets Trail Crew bring its whole crew into the game.
- `assets/drivers.js`: on top of `together.js`, for games where everyone drives their own truck at once. It keeps the trucks and clocks together, and lets the computer drive for whoever leaves.
- `assets/end.js`: the recap, Share, the picture and the high score tables.

New games use both. Copy from Camp Kitchen, the first to use them, or from No Way Back if everyone drives at once. The older games still have their own lobbies and `share.js`. Don't copy those into anything new.

A change to a shared file reaches every game that uses it, so run each of those games' tests.

## What makes them good to play

- **Playable in seconds.** Space or a tap starts. Teach by playing: one new thing at a time, a one-line tip when it first matters, then combinations.
- **Always leave a way through.** Generated obstacles keep a lane open, mazes keep a path open, and puzzles and trails are proven solvable by a script.
- **Warn before you punish.** Show a danger early enough to react, and make the cause of a loss obvious. If the player can't see why they lost, fix the drawing before the difficulty.
- **Look for the lazy way to win.** Convoy once had a line between two lanes where nothing could hit you. Try doing nothing, holding one button, and hugging an edge.
- **Losing a truck is a setback, not the end.** The next one takes over, with a moment to react.
- **Make mechanics touch each other.** Boulders fill gaps, honking moves elk, mud needs a tow. That beats adding another obstacle.
- **Get harder by combining and tightening,** not only by going faster. Speed also changes spacing and reaction time, so check late levels at their real speed.
- **Nobody waits long.** In multiplayer, use time limits, and let the computer take over for people who leave.

## Getting the difficulty right

Build the rules and a script that plays them before drawing anything. The first numbers were wrong in almost every game.

- **Look for exploits before tuning.** While Convoy's safe line was open, adding obstacles changed nothing.
- **Use several scripted players.** A perfect one shows that a level can be beaten. One with slow reactions and mistakes shows how hard it is. Careless ones, and ones who never buy anything, find dead ends.
- **Measure seconds between decisions, not speed.** Space things by the level's normal speed, so they don't bunch up after a crash.
- **Measure the longest wait for something new,** not only the total length.
- **Schedule one of everything a level promises,** then add random extras. Chance alone left some levels without their main feature.
- **Change grip and visibility in small steps.** They cause the sharpest jumps in difficulty.
- **Find out what a truck can do unaided,** then build obstacles just past it. Otherwise the new tool is optional.
- **Prove a puzzle needs its idea:** switch that rule off, and check that it can't be solved.
- **Try to cheat any shop:** buy, use, then sell.
- When a script gets stuck, check the script before blaming the level.
- Run the balance again after any change to a map or path.

## Controls

- Design for phones as their own game, not as a keyboard with buttons on top. Thumbs shouldn't cover the action, and each should have its own job.
- Detect touch with `matchMedia('(hover: none) and (pointer: coarse)')`, and change the words too: "Tap", not "Press Space".
- Touch targets are at least 44px. Allow for notches, and lay out upright and sideways phones separately.
- Speeds are in mph and distances in feet and miles, with a button for km/h that's remembered. See `units` in No Way Back's `game.js`.
- Keyboard: WASD and arrows both work, M mutes, V opens the volume window, P pauses. **Escape only pauses or leaves full screen.** It must never throw away a game or the end screen.
- Ignore the last frantic key presses when a run ends, so nobody skips their score. When a new truck takes over, freeze everything for about a second, or a key still held down sends it over too.
- On-screen buttons act on `pointerdown`. Phones send no click for a second finger while the first is steering. Use `click` only for the keyboard (`e.detail` is 0).
- Stop buttons taking keyboard focus (`preventDefault` on `mousedown`), or Space presses them again.
- A tap that opens a panel can also press whatever appears under the finger. `preventDefault` on `touchend` stops it.
- Ignore the mouse until it moves after Start or Resume, or the truck swerves toward the button.
- If players place things on small squares, show a magnifier beside the finger and place on lift.
- Steering toward a point has no reverse, so let blocked trucks back out by themselves, and leave no gap slightly narrower than a truck.

## Sound

- Use only CC0 recordings and music, and list each source in `sounds-credits.md` or `music-credits.md`. Horns and fanfares are made in code.
- Reuse `assets/sounds.js` before looking for more. Recordings are stored as text there so games also work when opened straight from a folder.
- Sound starts only after the first tap or key press. Every game has a visible mute button.
- Connect a game's sound to `CONVOY_MUSIC.effects(ctx)`, not straight to the speakers, or the Effects slider does nothing.
- Engine and tire sounds change pitch with speed. If they sound flat, check that first.

### Music

Every game has background music of its own, because engines and effects alone get tiring. `assets/music.js` plays it, and its Volume window has a slider for music and one for effects. Both are remembered, and shared by every game. The README's "Music and volume" says how to hook up a game.

**Match the music to what the player's head is doing,** not to how fast the trucks go. Read the game's README and ask: are they thinking, steering, laughing or lonely?

| Game | It feels like | So the music is |
| --- | --- | --- |
| Convoy | A mountain road trip that keeps speeding up | Bluegrass and lively folk |
| Hold the Pass | Unhurried planning in the snow | Lofi, mostly wintry |
| Mind the Gap | A silly party with sabotage | Ukulele and fairground |
| Switchback | Concentrating on one clean line | Easy country and folk guitar |
| Last Light | Alone in the desert at night | Soft, lonely guitar, with nothing that thumps or clinks |
| Trail Boss | Thinking, with no clock. It's OK to stop and think | Lofi |
| Winch Out | A slow, stubborn crawl | Banjo, blues and saloon |
| Supply Line | Tending a machine that grows into a bustling city | Cheerful lofi |
| Trail Crew | A long, friendly day's work | Warm acoustic and campfire |
| Powder Day | Speed and showing off in the snow | Electronic drums that speed up with your skis, and an electric guitar when you land a trick or crash |
| Camp Kitchen | A cheerful scramble around a campfire | Quick acoustic guitar and country, and frantic banjo when someone is almost out of patience |
| Trail Badges | A card game with friends around the fire | Warm, slow campfire acoustic |
| No Way Back | A race at full tilt, with the road falling apart behind you | Rock and country guitar, a little faster when the broken road gets close |
| Rockfall | Lining up a shot, then happy destruction | Lively bluegrass, country and rock guitar |

**The house sound is the mountains:** acoustic guitar, folk, bluegrass and country, at a pace that fits the game. Go easy on the banjo: a lot of it sounds southern, not outdoors. We tried funk and jazz on Convoy, and they were wrong for it. Hold the Pass, Supply Line, Trail Boss and Trail Crew are the laid-back ones, so they get lofi or warm acoustic. Mind the Gap is a party, so it gets ukulele and fairground tunes. Powder Day is about speed, so it gets drums.

Thinking games want slow, even music with long rests. Racing and party games can be fast. Give each game three tracks or more, so nobody hears one loop for an hour. A long game needs more: Trail Crew has seven. The first in the list plays first, so put the favourite there.

**What listeners turned down,** so you don't pick it again: songs with chains, pounding or animal noises, which sound like the game's own effects; short loops that repeat themselves; and slow starts where a drum beat should be. Trimming a song to begin at its drums fixed one of those.

**Music can follow the game.** Use it for the one thing the player should feel. `pace` speeds a song up without changing its notes. `hurry` swaps to another track while time is nearly up. `CONVOY_MUSIC.key()` lets a sound effect play in the song's key, as Powder Day's guitar does.

**Where to find it:**

- [OpenGameArt](https://opengameart.org) worked best. Use its advanced search, with type Music and license CC0, and search for moods and styles ("western", "lofi", "acoustic"). Files download without an account.
- Read the license on each track's own page. Search results and collections mix licenses, and CC-BY is not CC0. If a page offers a choice that includes CC0, that's fine. Skip covers of real songs, whatever the page says.
- Good CC0 musicians there: Holizna, TAD and (on Freesound) noel.wav for lofi, Komiku (also called Loyalty Freak Music) for gentle acoustic, Pro Sensory for country, and Zane Little Music.
- [Freesound](https://freesound.org) has good country and folk guitar, by BaDoink, Beetlemuse and Prime45. Search with `f=license:"Creative Commons 0" duration:[55 TO 400]`. The originals need an account, but the `-hq.mp3` preview linked in each sound's page doesn't, and is good enough.
- FreePD was a public domain music site, now closed, with plenty of banjo and bluegrass. The Internet Archive keeps [all of it](https://archive.org/details/freepd). `https://archive.org/metadata/freepd` lists every song, many with a style and a description from the musician. Check the tags inside each file: use only songs with a named musician, and skip any whose tags mention another license, as "Jack The Lumberer" does (CC-BY).
- The Internet Archive's normal download links lead to addresses our cloud sessions can't reach. `https://archive.org/cors/<item>/<file>` works. Don't trust a CC0 label on other uploads there, because people put it on records that aren't theirs.

**Choosing without ears.** Claude can't hear. It can read tags and descriptions, and measure with `ffmpeg`: length, tempo, and how much the loudness swings (`ebur128`, "LRA"). Skip anything that swings more than about 9 LU, because its quiet parts vanish under an engine and its loud parts startle. A person must listen before new music goes live.

**Preparing a track:** trim the silence at both ends, and fade out the last five seconds if it stops dead. Set it to -16 LUFS with peaks under -0.5 dB, so no track is louder than the next. Save as MP3 at about 80 kbps with the tags removed, around 1.3 MB each. Every browser plays MP3. Add it to `assets/music/`, to `TRACKS` and `GAMES` in `music.js`, and to `music-credits.md`.

**What we learned about playing it:**

- Fetch one track at a time, and only once someone is playing. Muted, or at zero, fetch nothing.
- `soft` in `GAMES` turns music down in games without engines. At the same loudness, it was up to 20 dB over their clicks and thumps.
- Quieter between rounds, silent when paused, and silent at once when the page is hidden.
- Phones only let a player start inside a tap, so one `<audio>` is woken at the first tap and reused for every track.
- Straight from a folder, browsers won't let a page mix a file, so `music.js` uses the player's own volume there.
- Offline, only songs heard before are kept. It tries the others until it finds one. If none load, the game goes without.
- The volume slider is squared, because ears don't hear evenly: half on the slider then sounds about half as loud.

## Sharing results

Like Wordle: a short emoji recap that gives nothing away, and a picture with the score. Phones get the share sheet, computers get the clipboard, and the button says "Copied!". Links go to the game's own page. Check that the recap fits a 320px-wide phone. `assets/end.js` does all of this. The game gives it the words, the emoji and a scene for the picture. Pick a lively moment for that, because the last frame is often a dull one.

## Counting how games go

Every game sends anonymous counts to our own stats server, so we can see where real people stop. A new game isn't finished until it does too. The events, and what a level means in each game, are in `README.md` under "Counting visits".

1. Load `../../assets/stats.js` in `index.html`, before the game's own files.
2. Copy the small `stats()` helper from the README into `game.js`, and check its name isn't taken there.
3. Call `start` when play begins, `reach` at each new level, and `end` when it's won, lost or left for the menu. Decide what a level is: the steps a player would say they got to.
4. Leave closing the page, restarting, timing, Share and the game's name to `stats.js`. It counts Share by the ids `share-text` and `share-picture`, so keep those.
5. Add the game to the README's table of levels, and a line for it to `GAMES` in `assets/tests/stats-games.js`. That test fails for any game in `games.js` that isn't counted.

- Don't count menus, demos behind the menu, or a guest rejoining the same online game.
- Send few details, with few different values: fixed names and small whole numbers. **Never a name, a join code or anything typed.** If you count something new, say so in `privacy.html`.
- The game must play the same when `stats.js` is missing or the server is down.
- It only counts on letsconvoy.dev, so nothing shows up from a local copy. That isn't a bug.

## Trail Crew hooks

The long version of Trail Crew opens and levels up its campsites by having people play short levels of the other games. `docs/trail-crew-hooks.md` explains the hook a game offers for that. Read it when adding a game, or when changing a game's test object, screens or `localStorage` names: Trail Crew watches them, so run `node games/trail-crew/long/tests/visits.js` afterwards.

## Playing online

**Most games should work both ways: together on one device, and online with each person on their own.** Every new game has join codes and invite links from its first version, made with the shared files, and isn't finished without them. Supply Line is the likely exception. Powder Day and No Way Back both went live without online play, and the owner had to ask for it. If a game ships without it, say so plainly to the owner first.

Camp Kitchen is the example to copy. Devices connect through PeerJS. Our server (the [convoy-scores](https://github.com/lets-convoy/convoy-scores) repository) introduces them and relays the game. If it's down, PeerJS's public service takes over: `assets/server.js` picks, and the join code's first letter tells guests which one the host used. The server takes any game, so a new one needs no change there.

To add it to a game:

1. Use `assets/together.js`, as `docs/shared-files.md` explains. It does the connecting, the lobby and coming back. You write what the game sends. If everyone drives at once, `assets/drivers.js` does most of that too: No Way Back is the example.
2. Never write a server address, a relay or its password into a game. The password is made fresh for each visitor.
3. Offer it on the start screen, next to playing on one device.
4. Give it `online: <most players>` in `games.js`, so a group on the front page can open it. Every game that waits for a start has the same Ready button and countdown, which `together.js` does.
5. Send `played-online` from every player ([Counting visits](README.md#counting-visits)). Update the game's README, its line in the main one and its card.

What we learned:

- Each device drives its own truck, so controls never lag. Only the host decides everything shared, such as pieces, money and scores.
- **Do things at the same time online.** Turns are for sharing one device. With a screen each, everyone builds, picks or races together.
- **Expect lost messages and dropped connections,** above all when someone switches apps. Guests confirm important messages, and the host repeats them until they do. Sending "start" once left players stuck in the lobby.
- Give each guest a random key in `sessionStorage`, so they get their seat back after a reload.
- Decide what happens when someone leaves: the computer takes over for a guest. If the host goes, the game ends, and everyone follows them to the front page or waits for them.
- Pausing, or a page in the background, must not stop the game for everyone else.
- Never fail silently. Show the player what went wrong, and don't let extras such as sound or full screen stop a game from starting.
- Treat everything another player sends as untrusted: check numbers, and never put their text into the page as HTML.
- Players on different versions can't join each other. Raise `VERSION` when the messages change, and every `?v=` in `index.html` with each release.
- With our relay, games always go through it, so players can't see each other's internet address. If our server is down they can, so say so before they connect.
- Claude.ai artifacts block these connections, so test on a real web address. Our server only answers letsconvoy.dev, so any other address gets the public service.

Test with several browsers at once, starting from Camp Kitchen's `tests/online.js`. Mind the Gap's `dropped.js` and `joining.js` go further into bad connections. Run each game's online test three ways: with a local PeerJS server, with our server, and with our server and `RELAY=1`, which sends everything through the relay. To run our server, clone convoy-scores next to this repository, then:

    go build -o play . && ORIGINS=http://localhost:8123 PLAY_HOST=127.0.0.1 PUBLIC_IP=127.0.0.1 RELAY_PRIVATE_FOR_TESTS=1 DATA_DIR=/tmp/scores HTTP_ADDR=:8099 ./play
    PLAY=http://localhost:8099 PORT=8123 RELAY=1 node games/camp-kitchen/tests/online.js

## Groups, calls and the shell

Friends in a group go from game to game, and can talk and type on the way. So while you're in a group, every page opens in a full screen frame on `party.html`, which holds the call. It's easy to break without noticing, because it only happens in a group, on letsconvoy.dev or with `window.CONVOY_PARTY_HERE` set. `docs/shared-files.md` explains it.

- Keep `travel.js` first in every `<head>`. It sets `window.CONVOY_SHELLED`.
- `window.top !== window` alone doesn't mean another site has framed the page. Check `CONVOY_SHELLED` too, or the group, music or offline play stops working in a call.
- A page the shell can't open lands on the front page. It opens the front page and each game's `index.html` or `together.html`. A new kind of page, or other characters after `?` or `#`, means changing `PAGE` in `assets/party.js`.
- The call button sits at the side of the screen, about 40% down. It moves off HTML buttons, links and fields by itself, but it can't see what's drawn on a canvas or a plain `div`, so don't put controls there.
- Don't give Y a job in a game. It's the talk key for push to talk.
- Calls always go through our relay. Connecting directly is something each person turns on for themselves, past a warning. Don't change that without asking the owner.
- Nothing about a call may depend on the game's page, which is replaced at every change of game.

## The front page and menus

**Don't crowd the main screen.** That's the owner's rule. Something new goes behind a button, in a drawer or on a settings screen.

- The front page is a picture, a name, the players and your best for each game, so they all fit on one computer screen. A game's `about` is only read by pointers and screen readers. There are five across, so a sixteenth game starts a fourth row: look that it still fits.
- The group panel stays shut behind **Play together** until it's asked for, or there's a group or a problem to show. Tests press `#together-open` before `#host`.
- `scores.html` shows one game and one level at a time.
- No Way Back's start screen has the modes down the side, and your truck and circuit in a bar beside Race. Their pickers are drawers, one open at a time, and units, engines and initials are under Settings. Tests press `#card-truck` or `#card-circuit` first.

## High scores and playing offline

Both are explained in `README.md`, and the server in the README of [convoy-scores](https://github.com/lets-convoy/convoy-scores).

- `assets/end.js` reports scores and shows the button. `docs/shared-files.md` has the steps for a new table.
- Never depend on the server. Games must start, play and end the same when it's off, slow or blocked.
- Don't trust the browser. The server decides what's believable, so put each new table's limits in its `boards.json`, and check them against the fastest bot and the best possible points.
- A score must never go down during a run, or the server stops believing it.
- Load `assets/offline.js` on every new page, and name files that load later in `data-keep`.
- Changing what's collected means changing `privacy.html` too.

## Before you push

1. Run the tests the change needs, not all of them: `node assets/tests/pick.js` lists them for your branch, and `--run` runs them. While you work, that short list is enough. Before going live, use `--release --run`. Steps 4 and 6 below are what it covers.
   - **Don't run tests that need a GPU, such as No Way Back's in a browser, on a machine without one.** Cloud sessions have none. `pick.js` names those without running them: run the same command on a computer that has one, or say they weren't run.
2. Play the real page in a browser at computer size, on a tablet, on an upright and a sideways phone, and on a small phone both ways (320 × 568 and 568 × 320). Repeat with the longest names, six-digit scores and saved bests. Look for page errors, missing files, sideways scrolling and covered buttons.
3. Look at screenshots, including with buttons held down. Tests don't notice ugly: one passed on 480 screens with the top bar at the bottom.
4. Changed something in `assets/`? Check every game that uses it, and the front page. For `together.js` and `end.js`, run `tests/online.js` and `tests/scores.js` in each game that uses them, and `node assets/tests/group.js`, which takes a group through every online game, again with `SHELL_IN=1`. For `together.js`, `server.js`, `talk.js` or `party.js`, run `assets/tests/call.js` too. For `drivers.js`, run No Way Back's `tests/online.js`.
5. New game? Write its page in `docs/games/`, and add it to `games.js`, the lists in `README.md`, `GAMES` in `assets/music.js`, and `GAMES` in `assets/tests/stats-games.js` and `offline.js`. Its card needs a 4:3 picture of real play with no buttons or scores in it. Space on the front page must still open Convoy.
6. New game, or changed how one starts, pauses or ends? Run `node assets/tests/stats-games.js <folder>` and `node assets/tests/music.js <folder>`.
7. After pushing, check the live site. It takes a minute or so to update.

Testing traps:

- Play whole games through the real page as well as with the rules alone. Each finds bugs the other misses.
- Test every speed setting, pausing at awkward moments, and removing something that's in use.
- Use new random seeds for each batch, and check that a test can fail by switching the fix off.
- A test that can't press a button may have found a real bug.
- Timed browser tests can fail falsely side by side. `pick.js` runs three at once and tries a failure again alone. If that keeps happening, add `--together=1`.
- Leave a margin on jumps and other physics limits, because uneven frame rates shift them.
- Choose layouts by shape as well as width, and give flexible grid tracks `minmax(0, 1fr)`, or a canvas can hold the page too wide.
- Share and Start must be visible without scrolling.

Scripts can't judge feel, sound or real phones. So far nearly all difficulty tuning rests on scripted players, and Safari is mostly untested. Say what wasn't tested, and ask a person to try it, on an iPhone or iPad if touch, sound or online play changed.

## Working in several sessions

- One game per session and branch. Stay in your game's folder, and propose its `games.js` and README lines for one session to add.
- Push early and often. Unpushed work is lost if a session stops.
- Ask before publishing or renaming, and tell the other sessions when `main` changes.
- Before showing a game, play-test it, and check button sizes, text and icons for overflow.

## Writing

Short, plain and friendly, in the games and in these files. Name things as a player would. Comments explain why, not what.
