# Convoy website

A small arcade of off-road games at https://letsconvoy.dev. Plain HTML, CSS and JavaScript, with no build step, framework or packages. Read `README.md` first for the layout and the rules for adding a game, and a game's own `README.md` before changing it. This file covers what those don't: the look, and what we learned making the games.

**Pushing to `main` puts it live, and this repo is public.** Work on a branch, and merge when the owner says so. Never commit private details.

## The idea

Three trucks travel together, and you get all of them home. Every game keeps the trucks, the trails and the look, and changes what you do. A new game needs its own answer to "what does being a convoy mean here?": following your exact line, towing each other, being pushed into a trap, or being the mountain that stops them.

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

- **Flat color only.** No gradients, blurs, soft shadows or textures on objects. The one exception is light and weather, such as headlights, darkness and fog. Depth comes from layers: far mountains pale, near ones dark, then two or three bands of ground.
- **One outline.** Every solid object has the same thin pale outline: trucks, rocks, trees, animals, cans, signs. Sky, mountains, ground, water and holes have none. Use the `outlined(paint)` helper in a game's `draw.js` (in `game.js` for Convoy). It draws the shape twice, so the outline sits around the whole object and stays the same width at any scale. Never outline shapes by hand. That is how some ended up with outlines and others without.
- **On snow** the pale outline disappears, so it turns blue-gray (`#7390A0`).
- **The trucks** are Rust (a short jeep), Slate (a long wagon) and Ochre (a dark pickup with an ochre rack). Keep their shapes and colors so people know them from game to game. The original art is in `assets/scene.js`.
- **Other landscapes** are recolors of the same layers, not new styles. `games/convoy/levels/themes.js` has ten, including red rock, snow, dunes and night. Start from those.
- **Type** is Rokkitt, a slab serif, from `assets/`: 800 for titles, 500 to 700 for the rest. Sentence case.
- **Panels and buttons** have rounded corners and a thick night-colored border. Main buttons are filled, others outlined. Icons are simple inline SVGs, not emoji. Emoji are only for shared results.
- **Motion** is small and physical: bouncing suspension, dust, a tow rope going tight. Calm it when `prefers-reduced-motion` is set.

## How a game is built

Copy the structure of `games/hold-the-pass/`. Most later games did.

- `sim.js` holds the rules, with no drawing and no page access, and its tuning in tables at the top. `draw.js` draws. `game.js` handles input, screens and the frame loop. `share.js` and `sound.js` are adapted per game.
- Run physics in small fixed steps, and keep chance out of the physics. Where a game needs surprises, use a seeded random number. The same input then gives the same run, so scripts can play the game, hints and computer players can use the real rules, and bugs can be repeated.
- Expose a small `window.<NAME>_GAME` object so tests can see the state.
- Limit the canvas to a pixel ratio of 2. If a phone can't keep up, draw fewer pixels.
- Pause and go quiet when the page is hidden.
- `localStorage` can be blocked, so wrap it in `try`, and keep the game playable without it. If a game is renamed, keep its old keys and leave a page at the old address that sends people on.

## What makes them good to play

- **Playable in seconds.** Space or a tap starts. Teach by playing: one new thing at a time, a one-line tip when it first matters, then combinations.
- **Always leave a way through.** Generated obstacles keep a lane open, mazes keep a path open, and puzzles and trails are proven solvable by a script.
- **Warn before you punish.** Show a danger early enough to react, and make the cause of a loss obvious. If the player can't see why they lost, fix the drawing before the difficulty.
- **Look for the lazy way to win.** Convoy once had a line between two lanes where nothing could hit you. Try doing nothing, holding one button, and hugging an edge.
- **Losing a truck is a setback, not the end.** The next one takes over, with a moment to react.
- **Make mechanics touch each other.** Boulders fill gaps, honking moves elk, mud needs a tow. That beats adding another obstacle.
- **Get harder by combining and tightening,** not only by going faster. Speed also changes spacing and reaction time, so check late levels at their real speed.
- **Nobody waits long.** In multiplayer, use time limits, and let the computer take over for people who leave.

## Controls

- Design for phones as their own game, not as a keyboard with buttons on top. Thumbs shouldn't cover the action, and each should have its own job.
- Detect touch with `matchMedia('(hover: none) and (pointer: coarse)')`, and change the words too: "Tap", not "Press Space".
- Touch targets are at least 44px. Allow for notches, and lay out upright and sideways phones separately.
- Keyboard: WASD and arrows both work, M mutes, P pauses. **Escape only pauses or leaves full screen.** It must never throw away a game or the end screen.
- Ignore the last frantic key presses when a run ends, so nobody skips their score.

## Sound

- Use only CC0 recordings, and list each source in `sounds-credits.md`. Horns and fanfares are made in code.
- Reuse `assets/sounds.js` before looking for more. Recordings are stored as text there so games also work when opened straight from a folder.
- Sound starts only after the first tap or key press. Every game has a visible mute button.
- Engine and tire sounds change pitch with speed. If they sound flat, check that first.

## Sharing results

Like Wordle: a short emoji recap that gives nothing away, and a picture with the score. Phones get the share sheet, computers get the clipboard, and the button says "Copied!". Links go to the game's own page. Check that the recap fits a 320px-wide phone.

## Playing online

Only Mind the Gap does this. Devices connect directly through PeerJS, which introduces them and carries no game data. Treat everything another player sends as untrusted: check numbers, and never put their text into the page as HTML. Expect phones to drop the connection whenever someone switches apps. Raise the version numbers its README describes with each release.

## Before you push

1. Run the game's own checks (in its `tests/` or `tools/` folder, listed in its README).
2. Play the real page in a browser at computer size, on an upright phone, on a sideways phone and on a small phone (320 × 568). Look for page errors, missing files, sideways scrolling and covered buttons.
3. Look at screenshots. Tests don't notice ugly.
4. Changed something in `assets/`? Check every game, and the front page.
5. New game? Its card needs a 4:3 picture of real play with no buttons or scores in it. Space on the front page must still open Convoy.
6. After pushing, check the live site. It takes a minute or so to update.

Scripts can't judge feel, sound or real phones. Say what wasn't tested, and ask a person to try it, on an iPhone or iPad if touch, sound or online play changed.

## Writing

Short, plain and friendly, in the games and in these files. Name things as a player would. Comments explain why, not what.
