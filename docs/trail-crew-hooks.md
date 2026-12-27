# Letting your game unlock parts of Trail Crew

The long version of Trail Crew (`games/trail-crew/long/`) has eight campsites. Each belongs to a game on this site. Playing a short level of that game opens the campsite, and each further level lets more be built there:

| Campsite level | What it does |
| --- | --- |
| 1 | Opens the campsite, and about a third of its upgrades can be bought |
| 2 | About two thirds |
| 3 | All of them |

This page is for people making games who want theirs to count. Trail Crew runs your game in a frame over its own page, so the player never leaves. It only needs to know how far along they are.

## The hook

Put one object on `window`. This is all of it:

```js
window.TRAIL_CREW_HOOK = {
  view: '#view',                  // the canvas to photograph when the goal is met
  begin: function (level) {},     // optional: called once, so you can start the right level
  progress: function (level) {    // how much of the goal is done, as a whole number from 0
    return roadsDriven;
  }
};
```

- `level` is 1, 2 or 3. Each should be a bit harder or longer than the last. Aim for 3 to 5 minutes.
- `progress` is called about four times a second. Keep it cheap, and don't change anything in it.
- Count from the start of this visit, not from the player's whole history. If you carry saved progress between visits, note where it stood in `begin` and count from there.
- Never let it go down after it reaches the goal, and don't count a loss.
- Set the hook as your script loads, not after the player presses start.
- Your page is opened with `?crew=1`, `?crew=2` or `?crew=3`, if you'd rather check that, for example to skip a menu.

The goal itself (the number to reach, and the words the player reads) lives in Trail Crew, so your `progress` and its `of` must count the same thing.

## Games for more than one

Trail Crew is played by a crew of up to four. If your game plays online, the others join whoever starts it at the campsite. Add two things to the hook:

```js
  host: function () {},            // open a game others can join
  code: function () { return ''; } // its six-letter code, or '' until it's ready
```

- The others open your page at `#join-CODE`, so it must join straight from that address.
- The starter still starts the game, from your lobby. If it uses `together.js`, everyone else has to press Ready first.
- `progress` is only read on the starter's device, so count what the whole crew does there. The others are shown that count, and get their picture when the starter finishes.
- Seat at least four.

Without a hook, this is the `crew` entry in `visit.js`. Mind the Gap has one.

## Adding the game to a campsite

The hook tells Trail Crew how a visit is going. It doesn't add your game by itself. Someone working on Trail Crew also does this, in `games/trail-crew/long/`:

1. In `visit.js`, give a campsite in `LIST` your game. There are eight, so a new game takes one over unless the map gets another.

   ```js
   lake: { camp: 'Frozen Lake', game: 'Your Game', folder: 'your-game', keys: ['your-game-'], view: '#view', levels: [
     { goal: 'Drive 2 roads', did: 'Drove 2 roads', of: 2 },
     { goal: 'Drive 3 roads', did: 'Drove 3 roads', of: 3 },
     { goal: 'Drive 4 roads', did: 'Drove 4 roads', of: 4 }
   ] },
   ```

2. `keys` are the starts of your `localStorage` names. Trail Crew sets those aside before a visit and puts them back after, so a visit starts fresh and can't spoil the player's own save. Sound and mute settings are left alone. Add `keep: true` if a visit should carry on from the last visit, such as with new puzzles each time.
3. A brand new campsite also needs an entry in `CAMPS` in `sim.js` (what can be built there) and a place in a map's `photos` in `map.js`.
4. Run `node tests/visits.js`.

## Without a hook

Today's eight games have no hook. `visit.js` watches each one through the object it already exposes for tests (`window.<NAME>_GAME`), using the entry's `watch` function. That works, but it breaks when a game's insides change. A hook takes priority over `watch`, so a game can add one whenever it likes. If you change one of these games, run `node games/trail-crew/long/tests/visits.js`.

## Things to check

- The game works inside a frame, at phone size, with its controls on screen.
- A mute button with the id `mute` or `game-mute` and `aria-pressed`, so Trail Crew can carry over the player's choice.
- Links that leave your game bring the frame straight back.
- Nothing needs a level higher than the player has: level 1 must be playable with an empty save.
