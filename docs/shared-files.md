# Shared files

What every game can use from `assets/`, so nobody writes it twice. This page covers the two biggest: playing online (`together.js`) and the end of a game (`end.js`). Camp Kitchen uses both, so its `game.js` is the example to copy.

| File | What it does |
| --- | --- |
| `together.js`, `together.css` | Hosting, join codes, invite links, the lobby, Ready and the countdown, people leaving and coming back, and [groups that go from game to game](#a-group-goes-from-game-to-game) |
| `end.js` | The recap, Share, the picture and the High scores button on the end screen |
| `scores.js`, `scores.css` | The high score tables. `end.js` calls it for you |
| `server.js` | Talks to our play server, for both of the above |
| `party.js`, `talk.js`, `talk.css` | The shell a group lives in, and [voice and chat](#voice-and-chat-the-shell) |
| `stats.js` | Anonymous counts. See "Counting visits" in the README |
| `offline.js` | Playing without a connection. Load it last |
| `pad.js` | Game controllers |
| `sounds.js` | The recordings |
| `music.js`, `music.css` | Background music, and the Volume window. See "Music and volume" in the README |
| `travel.css`, `travel.js` | The moves between pages. Every page loads both in its `<head>`. See "Moving between pages" in the README |
| `base.css`, `scene.js`, `rokkitt.woff2`, `convoy-logo.svg` | The look: base styles, the original truck art, the font and the logo |
| `drivers.js` | Keeping trucks and clocks together when everyone drives at once online. See [below](#everyone-drives-at-once-driversjs) |
| `rewind.js` | Online play where every device runs the game and only presses are sent, with the clock for when the server is down. No Way Back uses it, and its top says how |
| `3d/` | Driving a truck in 3D: roads, vehicles, scenery and the renderer. See [below](#driving-in-3d) |
| `peerjs.min.js` | The library under `together.js`, which loads it when it's needed |

**A change to a shared file reaches every game that uses it.** Run each of those games' tests before pushing, not only the one you're working on.

Who uses what:

| | `together.js` | `end.js` |
| --- | --- | --- |
| Camp Kitchen | Yes | Yes |
| Trail Badges | Yes | Yes |
| No Way Back | Yes, with `rewind.js` | Yes |
| Rockfall | Yes | Yes |
| Mind the Gap, Winch Out, Last Light, Powder Day | Yes, with [their own lobbies](#a-game-with-its-own-lobby) | Not yet: their own `share.js` |
| Both Trail Crews | Only the connection, because friends drop into a world that's already going | Not yet: their own `share.js` |
| The front page | Yes, for a group that hasn't picked a game | |
| Convoy, Hold the Pass, Switchback, Trail Boss | Not played online | Not yet: their own `share.js` |
| Supply Line | Only on its test page, `together.html` | Not yet: its own `share.js` |

## Loading them

In this order, before the game's own `game.js`:

```html
<link rel="stylesheet" href="../../assets/scores.css">
<link rel="stylesheet" href="../../assets/together.css">
...
<script src="../../assets/server.js"></script>
<script src="../../assets/scores.js"></script>
<script src="../../assets/end.js"></script>
<script src="../../assets/together.js"></script>
```

`together.js` needs `end.js`, for copying the invite link. `end.js` works without the others.

## Playing online: `together.js`

The shared file gets everyone into the same game and keeps them there. The game decides what to send while it's played. The top of the file lists every option.

```js
var room = window.CONVOY_ROOM({
  game: 'camp-kitchen', name: 'Camp Kitchen',
  version: 4,                    // raise it when your messages change, so old and new pages don't mix
  most: 4,                       // players, host included
  box: $('room'),                // an empty element in your panel. The choices and the lobby are built in it
  go: $('again'),                // your Start button, held back until everyone's ready
  colors: COLORS,                // one for each place
  computers: 'computer cook',    // what can fill an empty place. Leave out for none
  place: 'cook',                 // what someone gets back when they return
  couch: controllers,            // leave out unless several can play on one device, each on a controller. Answers how many
  here: playOnThisScreen,        // leave out if the game can't be shared on one screen. Never offered on touch screens
  show: function (view) {},      // put up your own panel, see below
  message: function (n, m) {},   // something arrived
  took: function (n, returned, extra) {}, left: function (n) {}, away: function (n, is) {},
  background: function (dt) {}
});
```

**Your panel.** `show` is called for each step with `{ title, note, part, start, back }`. Put up the title and note, a button saying `back` that calls `room.leave()`, and if `start` is true, a Start button. Show the box when `part` is `'choose'` or `'lobby'`, and hide it when it's empty. Give the box colors that fit your panel with `--room-ink`, `--room-back`, `--room-main` and `--room-on-main`.

**The course of a game:**

1. `room.choose()` opens the choices: host, join, or this screen.
2. In the lobby, each guest presses Ready, and the host can remove anyone. Start stays off until every guest is ready.
3. The host presses Start. If `room.ready()`, your code calls `room.count(begin)`, where `begin` is what starts your game. Everyone sees "Starting in 3", and pressing again, or someone who isn't ready, stops it. Playing alone skips it. A game with a countdown of its own, like No Way Back, can start at once. Then your code calls `room.start()`. It answers with who has each place: a seat, or `null` for a computer. Place 0 is the host.
4. The host sends with `room.tell(n, m)` to one place, or `room.send(m)` to everyone. Guests send to the host with `room.send(m)`.
5. When a guest hears that a game has begun, it calls `room.playing(n)` with its own place.
6. Both call `room.over()` at the end. The host goes back with `room.lobby()`, and guests with `room.again()`. Give both a button for it: a guest who stays on the result isn't ready, so nobody can start.

To show guests in the lobby what the host has picked, such as a map, give `about: function () {}`, which returns something small to send, and `told: function (about) {}`, which guests get about once a second. Check it like any message. No Way Back does this with its circuits.

Call `room.beat(dt)` every frame, and `room.enter()` once when the page is ready: it follows invite links, and reopens a host's game after a reload.

**Ready, and removing people.** `together.js` does all of it: the buttons, who's being waited for, and hearing about it when messages get lost. You pass your Start button as `go`, and check `room.ready()` before starting, because a key press can start a game too. Being ready lasts for one game. People on the same device are ready together, and computers always are. Someone removed can't come back in to that game from the same tab, but can from a new one, in case it was a mistake.

**Several on one device.** With `couch`, a device gets a place for each of its controllers. `room.mine(n)` lists every place played where place `n` is, or the host's own if `n` is left out. A message from that device arrives as its first place, and `room.tell` to its other places sends nothing, so tell each device once which places are its own. `took` gets `extra` when the place is a second one on a device that's already there.

**What you still have to do:**

- Give every message a `t`. Names starting with `room`, `beat`, `hello` and `no` are taken.
- Check everything that arrives. It came from someone else's device. `crew.js` in Camp Kitchen reads a whole message before changing anything.
- Don't depend on any one message. Camp Kitchen's host sends the whole camp 12 times a second, and the first one a guest sees starts its game.
- Let a guest's own player move at once, and correct it when the host answers (`Ahead` in Camp Kitchen's `crew.js`).
- Put the computer in charge in `left` and `away`, and give the place back in `took`.
- Keep the host's game going in `background`, which runs while their page is hidden.
- Send `played-online` from every player.

`room.blocked` is true where these connections can't work, such as in Claude's previews. The choices say so by themselves.

### A group goes from game to game

Friends who are playing together stay together. When the host goes back to the front page, by any route, everyone's page follows. When the host opens another game, they follow there. The code stays the same all evening, and a code or link for the wrong game leads to the right one. `together.js` does all of this, with no work in the game, as long as:

- `game` is the name of the game's folder in `games/`, because it's how pages find it.
- The game has `online: 4` in `games.js`, with the most people who can play. The front page only opens games that have room for the group.
- Leaving goes through `room.leave()` or, with your own lobby, `NET.close()`. A host who leaves in the middle of a game takes everyone to the front page. A host who leaves from the lobby ends the group. A guest who leaves goes alone.
- Your game can lose the host at any moment. Guests see "Waiting for the host", and go on when they're back.

Inside Trail Crew's campsites none of this applies, because the crew is already together.

### Voice and chat: the shell

While you're in a group, every page opens inside a full screen frame on `party.html`, so a call carries on as the host changes games. `together.js` moves people there when they host or join, on letsconvoy.dev only. To try it on your own computer, set `window.CONVOY_PARTY_HERE = true` before `together.js` loads.

For a game this means:

- `window.top !== window` no longer says that someone else has framed the page. Use `window.CONVOY_SHELLED` with it, as `travel.js` sets it.
- Full screen goes to the shell, so the game's `fullscreenchange` doesn't hear about it there.
- The call button sits at the side of the screen, about 40% down on the left, and players can drag it. Until someone does, it moves off any HTML button, link or field under it. It can't see controls drawn on a canvas, or a touch area that's a plain `div`, so keep those clear of it.
- `party.js` only opens the front page, and `index.html` or `together.html` in a game's folder (`long/` too). Anything else lands on the front page. `PAGE` at its top is the rule.
- Links to other sites open in a new tab, so they don't end the call.
- A call lowers the game's sound while someone talks, through `CONVOY_MUSIC.hush`, so connect sound to the mixer as the README says.
- In push to talk, Y is the talk key unless the player picks another.

The call is its own set of WebRTC connections, relay only unless both people choose otherwise. `node assets/tests/call.js` tests it against our server, and `SHELL_IN=1 node assets/tests/group.js` takes a group through every online game inside the shell.

### A game with its own lobby

Older games drew their own lobbies. They use the two parts underneath `CONVOY_ROOM`. New games shouldn't.

```js
var NET = window.CONVOY_NET({ game: 'winch-out', name: 'Winch Out', version: 2, most: 2 });   // most: guests, without the host
var READY = window.CONVOY_READY({ net: NET, box: $('lobby-ready'), go: $('main'), seat: function (id) {}, name: function (seat) {}, can: function () {}, changed: function () {} });
```

`READY.open(host)` goes in the lobby, `READY.start(begin)` on the Start button, and `READY.shut(true)` where play begins. `READY.is(seat)` says who's ready. `READY.next(say, begin)` starts the next round by itself after 20 seconds, so nobody waits long for the host.

### Everyone drives at once: `drivers.js`

Use it with `together.js` in any game where each person drives their own truck on their own device. No Way Back is the example. Load it after `together.js`.

```js
var line = window.CONVOY_DRIVERS({ room: room, step: 1 / 60, shape: { s: [0, 9000], x: [-60, 60], push: true }, /* the rest is at the top of the file */ });
```

| It does | Your game does |
| --- | --- |
| Sends each person's truck to the host, and every truck to everyone, 12 times a second | Says what to send about a truck, with limits (`shape`) |
| Starts the race on every device, and hands over the right truck, whatever was lost on the way | Starts a race from the host's `setup` (`begin`) |
| Keeps the clocks together, and drives late news forward to now | Drives one truck on for a few steps (`ahead`) |
| Eases corrections in, so nothing jumps (`smooth`) | Draws |
| Notices who has gone quiet, and who has a truck back | Lets the computer drive (`hand`) |
| Carries what only the host decides | Fills it in and applies it (`shared`, `take`), and hears a guest's claims (`report`, `heard`) |

- Your rules must run in fixed steps with no chance in them, or devices disagree about trucks between messages.
- A truck marked `far` belongs to another device. Don't wreck it, bring it home or let it knock things over: wait to be told.
- Check a guest's claims. No Way Back's host only believes someone is home if their truck was near the finish.
- Pass `took`, `left` and `away` from the room to `line.hand`, and call `line.hand(0, false)` while the host's page is hidden.

### Trail Crew

```js
room.hook({ view: '#view', begin: function (level) {}, progress: function (level) { return trucksFed; } });
```

This sets `window.TRAIL_CREW_HOOK`, and adds the two parts that let a whole crew into the game: hosting, and the join code. The game only counts progress. It still needs a campsite: see [trail-crew-hooks.md](trail-crew-hooks.md).

## The end of a game: `end.js`

```html
<div id="share" hidden></div>
```

```js
var END = window.CONVOY_END.create({
  name: 'Camp Kitchen', folder: 'camp-kitchen', icon: '🍳', box: $('share'),
  lines: function (run) { return ['12 of 24 trucks fed', '🟩🟩🟨⬛']; },   // one line of words, then rows of emoji
  marks: function (run) { return ['#6F9A5B', '#E0A23A']; },             // optional: the picture's row of squares
  head: function (run) { return { big: '5:04.31', small: '1st overall', rows: [['Elephant Hill', '1:45.20', '2nd']] }; },   // optional: for results that aren't points, as in No Way Back
  scene: function (run) { return canvas; }                              // optional: what the picture shows. Without it, there's no picture button
});

END.start({ board: 'camp-kitchen', read: function () { return score; } });   // a run begins
END.show({ score: 1200, record: true });                                     // it ended. Add whatever `lines` needs
END.drop();                                                                  // it was left
```

- Keep the id `share` on the box. The High scores button looks for it, and the buttons inside have the ids that `stats.js` counts.
- You show and hide the box. `end.js` fills it.
- `scene` is drawn 1200 wide and 490 tall, and cropped to fit. The last frame is often a dull one: Camp Kitchen remembers its busiest moment and draws that.
- `END.best(key)` and `END.keep(key, value)` hold this browser's own best, saved as `<folder>-<key>`. For the front page, put the same names in `best` in `games.js`.
- For a table of times, pass `time: true` to `start`, and put the time in hundredths of a second in the run's `value`. `saved`, `again` and `more` work as in `scores.js`.
- `CONVOY_END.copy(text)` and `CONVOY_END.send(button, sheet, text)` are for anything else worth sending.

### A high score table

The tables live on the server, in `boards.json` in the [convoy-scores](https://github.com/lets-convoy/convoy-scores) repository. Add yours there, and have the server redeployed, before the game goes live:

```json
{"id": "camp-kitchen", "game": "Camp Kitchen", "name": "Alone", "kind": "points", "least": 1, "most": 12000, "rate": 40, "burst": 2000}
```

`most` is a score nobody can beat. `rate` is points a second over a whole game, and `burst` is how many can come at once. Measure both with the fastest scripted player, and leave room. Until the server knows the table, the High scores button stays hidden and everything else works.

`with` in `start` says what it was played with, such as `'Wagon'`, and `attempt` which try it was. Both show under the score. The server must take them for that table first: it refuses a run with anything it doesn't know, and then the button stays hidden.

`CONVOY_SCORES.look('convoy')` opens a table to read, without a game having just been played.

To share a link to more than the game's page, such as one day's race, give `END.create` a `link: function (run) { return '?day=' + run.day; }`. It's added to the game's address.

If a game has a table for every level, ask for initials once instead of after each one: `CONVOY_SCORES.ask(then)` before the first game (`ask.wanted()` says if they've never been asked), and `auto: true` in `start`. No Way Back does this. Keep a button for changing them, showing `CONVOY_SCORES.initials()`.

For a total across several games, each with its own table too, such as Rockfall's packs: `var total = CONVOY_SCORES.hold({ board, read })` watches it to one side while `start` and `finish` carry on as usual. At the end, `CONVOY_SCORES.take(total)` and then `END.show` put it on the end screen. `CONVOY_SCORES.release(total)` gives it up.

A score must never go down during a run. Online, a guest should only report what the host has confirmed.

## Moving an older game over

One game at a time, on its own branch.

1. `end.js` first. Keep the game's words and emoji, and delete the copying and sharing code from its `share.js`.
2. Every older game already connects through `together.js`. Its lobby can move to `CONVOY_ROOM` when there's another reason to change it.
3. Raise the game's version if its messages change, and every `?v=` in its `index.html`. People on the old page can't join the new one until they reload.
4. Tests use a local service through `window.CONVOY_ONLINE_SERVICE`, and reach the connection at `CONVOY_NET.now`. Run all of them.
5. Update the table at the top of this page.

## Testing

- `assets/tests/group.js`: a group on the front page goes through every online game and back, with Ready and the countdown in each. `ONLY=winch-out,rockfall` picks games.
- `games/camp-kitchen/tests/online.js`: four devices over real connections, with lost messages, people leaving and coming back, nonsense messages, and the Trail Crew hook. `DELAY=150` slows it down.
- `games/no-way-back/tests/online.js`: the same for `rewind.js`, in a race.
- `games/camp-kitchen/tests/scores.js`: real evenings ending on the tables, a server without the table, no server at all, and the picture. It uses a stand-in for the server, or the real one with `PLAY=http://localhost:8099`.
- `node assets/tests/lobby.js <folder>` checks the lobby in any game that uses `together.js`: Ready, and removing people.
- `node assets/tests/stats-games.js` and `node assets/tests/offline.js` check every game.

## Fast tests

Two files in `assets/tests/` save most of the waiting. No Way Back uses both, so copy from its `tests/`.

**`run.js` runs a game's tests side by side.** The game lists them in its own `tests/all.js`: a name, the command, the files the test depends on, and rough seconds.

- A test that passed before with the same files is left out. Any change to a file in `uses` runs it again, so list everything the test loads. A whole folder is fine. If in doubt, list more.
- `alone: true` is for a test that listens or measures time, and needs the computer to itself. `needs: 3` is for one with several pages that must keep up: it takes the room of three.
- A test is stopped after `LIMIT` minutes (15). `pick.js --run` opens three browser tests at once. If a computer hangs or tests fail that pass alone, use `--together=1`.
- `gpu.js` is loaded before each test, so its browser draws 3D with the graphics card where there is one. `node assets/tests/gpu.js` says what it draws with, and how fast.
- Each test gets its own port in `PEER`, for a local PeerJS server. Web servers should listen on port 0, which picks a free one.
- A test that fails gets one more go by itself, and the list says so. One that often needs it should have `needs`, or a longer wait for the page.
- Tests should close their own browsers. If one is stopped halfway, `run.js` closes what it started, and nothing else.

**`fast.js` runs a page's clock faster**, so a two-minute race takes 25 seconds. Call `install(page)` before opening the page, and `hurry([pages], 5)` once it's open. Frames still come at the usual pace, so each covers more time, as on a slow phone. No Way Back's race tests go five times as fast, and `SPEED=10` makes it ten. Online, the network's delays count ten times over too. Sound, CSS and the network keep their own time: test those at normal speed. A stand-in score server has to run its clock faster too, as in No Way Back's `scores.js`.

If a test only checks rules, don't open a page for it. A race in plain Node takes well under a second.

## Driving in 3D

`assets/3d/` came out of No Way Back, so another game or map can have the same roads, trucks and mountains. There's no library in it. Load only what you need, in this order:

| File | Global | What it does |
| --- | --- | --- |
| `road.js` | `CONVOY_ROAD` | Turns a list of straights, bends and jumps into a road: where its middle is, how steep and wide it is, and what the ground is |
| `drive.js` | `CONVOY_DRIVE` | The five vehicles, every kind of ground, and one step of driving: grip, hills, rivers, jumps and boost |
| `models.js` | `CONVOY_MODELS` | The trucks, their cabs, and trees, rocks, elk and signs, all built in code |
| `gl.js` | `CONVOY_GL` | The renderer: flat poster colors, the pale outline, haze and headlights. `create` gives null where there's no WebGL, so say so kindly |

**These are the base. A game's own look lives in the game's folder,** so changing one game can't break another. Don't change how a shared shape or `gl.js` looks for one game's sake:

- **Shapes:** make a `models.js` of your own that starts from the shared one and adds or replaces what it needs. `CONVOY_MODELS.tools` has the builders (`box`, `beam`, `lathe` and so on). Copy the idea from No Way Back's [`look/models.js`](../games/no-way-back/look/models.js), which keeps the shared trucks and brings its own elk.
- **The renderer:** if options aren't enough, copy `gl.js` into your folder under your own name, as No Way Back did for its shadows and layered haze.
- **Pictures** go in your folder too. Change a shared file only for something every game should get, such as a bug fix, and then check every game that uses it.
- No Way Back's scenery, elk and extra shapes are only its own, in `games/no-way-back/look/`. Its README explains them. Start from a copy if another game wants them.

- `road.js` and `drive.js` never touch the page and have no chance in them, so scripts in Node can drive too.
- The game owns the race. `CONVOY_DRIVE.move(sim, truck, input)` asks your `sim` for its road and tells it what happened. No Way Back's `sim.js` is the example, and its `draw.js` shows how the pieces are drawn.
- A road can be worn. `faces: [[from, to, how]]`, in shares of the stage, lays `cracked`, `washboard`, `ruts`, `stones` or `ledges` over the ground that's there, and `step` is how high the ledges are, in meters. `FACES` in `drive.js` says what each does to grip and speed, `road.worn(s)` says what's at a place, and No Way Back's `look/land.js` draws it. Without `faces`, nothing changes.
- No Way Back's high scores depend on `road.js` and `drive.js`. After changing either, run its `tests/same.js` before and after: the lines for stages that are live must not change. Then run its `drive.js` and `models.js`.

**Our server's limits.** The play server counts how often one household asks for a way in to the relay, and how often it connects. A group changes pages a lot, so `server.js` keeps the relay's details in the tab for six hours, and `together.js` tries a busy service a few times before it gives up or changes the code. Check both with `PLAY=http://localhost:8099 PORT=8123 node assets/tests/group.js`, against a local copy of the server.
