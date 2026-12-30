# Supply Line: Frostpine test

A copy of the game for trying two ideas on Frostpine Pass, from the fifth project on:

- **Small yards.** Each building has room for three waiting trucks. Any more line up on the road.
- **Towns keep ordering.** The newest finished places go on asking for goods. An order met in time brings people and a truck, and every third one an overpass. A late one costs nothing.

It also has the moving ski lift, trucks that are freed between steps, and cheaper bridges.

It has its own rules, saves and drawings, and shares only `style.css` and `share.js` with the real game. Its saves start with `supply-line-next-`. It can start from a copy of a real Frostpine game, which it only reads. Nothing links here, and it sends no scores.

`start.js` is a ready-made game with four projects built. The tests are the real game's, plus the new rules at the end of `tests/rules.js`.

If the ideas work out they move into the real game, and this folder goes.
