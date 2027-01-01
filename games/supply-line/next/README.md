# Supply Line: Frostpine test

A copy of the game for trying ideas on Frostpine Pass. On every piece of land:

- **Two or three projects before the next land opens.** The last one has to be kept supplied: it uses a little of each good every 8 seconds, 16 times over. If something runs out it waits, and nothing is lost.
- **A reward after each project.** Pick one of three: more trucks, overpasses, faster trucks, quicker loading, bigger yards or a faster workshop. The game waits until one is picked.
- **Six trucks at most for each building.** Moving more of something takes another building. The ongoing orders are big enough that one of a kind can't keep up. Trucks also come more slowly.

From the fifth project on:

- **Small yards.** Each building has room for three waiting trucks. Any more line up on the road.
- **Towns keep ordering.** The newest finished places go on asking for goods. An order met in time brings people, and every third one a truck and an overpass. A late one costs nothing.

It also has the moving ski lift, trucks that are freed between steps, and cheaper bridges.

It has its own rules, saves and drawings, and shares only `style.css` and `share.js` with the real game (`rewards.css` is its own). Its saves start with `supply-line-next-`. It can start from a copy of a real Frostpine game, which it only reads. Nothing links here, and it sends no scores.

`start.js` is a ready-made game with four projects built and a reward waiting. The tests are the real game's, plus the new rules at the end of `tests/rules.js`.

If the ideas work out they move into the real game, and this folder goes.
