# No Way Back

A first-person rally race. Five trucks race home on a road that's falling apart: it breaks up behind everyone, and half of it drops away in places ahead. You see it all from the driver's seat, and what's behind you in the mirror.

One person can race alone, two can share a keyboard, and up to five can race online, each on their own device. Rivals fill the empty seats.

**What being a convoy means here:** a line of trucks is faster than one alone. Tuck in behind the others, then pick your moment to pull out.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small WebGL renderer, so there's no library either.

- `sim.js`: the rules, with no drawing in them. Rivals and the crumbling road are the tables at the top
- `stages.js`: the stages, and the circuits they make up
- `campaign.js`: the campaign's 20 stages, and the legs they're in
- `daily.js`: makes Today's race from the date
- `draw.js`: the view from the seat, the mirror, falling slabs, dust, snow and ash
- `joined.js`: the road from one stage's finish to the next one's start, and the drive along it. `trip.js` gets the next stage ready while you race. See [One long trip](#one-long-trip)
- `crew.js`: what online racing sends and checks, and how a race is saved and put back. `online.js`: who has which truck, and where the clock is
- `game.js`: input, screens and the frame loop. `sound.js`: horns, tires and the rest. `engine-sound.js`: one truck's engine, from the loops in `sounds/`. The menu's Engines button switches between those and the old recordings, and `NEW` in `sound.js` is what people get until they choose
- The road, driving and trucks are shared, in `../../assets/3d/`: [Shared files](../../docs/shared-files.md#driving-in-3d) explains them. The scenery and renderer are this game's own, in `look/`: see [The look folder](#the-look-folder)

## The rules

- Five race, and places are worth 10, 8, 6, 4 and 2 points. A race is one circuit: three or four stages in a row. Most points wins
- The road breaks up from the start line on, at the stage's `crumble` speed. It speeds up if it drops too far behind the last truck, so somebody always has it in their mirror. If it catches you, you score nothing for that stage, but you're still in the race
- In places, half the road drops away right in front of you: it cracks about 1.9 seconds before you'd get there, then falls in pieces. Nothing marks it beforehand. The other half always holds
  - It goes when the first person reaches it, so rivals in front get over it. Anyone coming up behind sees it go again, the same distance ahead
  - Just past a crest, it goes before you take off, since nobody can steer in the air
  - A truck that's less than 10 m short of it when it goes is already past the break
  - Online, every device works it out for itself, so a slow connection doesn't shorten the warning
- Two lights on the dash warn you: white for bends, red for everything else. Bends, hills, jumps and rivers light well ahead. Rocks, logs, elk and a falling road light late
- Boost is fast and heats the engine. Overheat it and there's no boost for 6 seconds, but the truck drives as fast as ever
- Close behind another truck you go 7% faster, and cool faster
- Hitting a rock, falling in a hole or going over the edge costs about 3 seconds, and the road behind doesn't wait
- Honking moves elk. They stand, look up, walk or trot off, and stay on ground they could stand on
- On Cottonwood Creek, four side-by-sides drive back and forth across the road, about 1,200 m in. Clip one for a small boost: no heat, and the rough doesn't slow you for a moment. Only people can clip them: rivals drive on through, or the ones in front would take them all. A knocked-over one is back 4 seconds later. Online, everyone sees the same ones go
- Bridges have rails that a truck can go through. Canyon walls and snow sheds only slow you down
- Rivers have a pale, shallow side and a dark, deep one. The deep side pulls you along and gets you stuck if you go too slowly. Swinging the wheel from side to side rocks you free, a push from behind does too, and it lets go by itself after a few seconds. Boosting through is quickest of all
- Red flags mark a gap to jump. Every vehicle clears it at an ordinary speed. A slow one falls in
- On the mountain circuits, steep climbs slow you down and steep descents run away with you. Loose rock and deep snow give the tires less to push with, so a run-up helps
- Mud and sand sometimes cover half the road. The other half is quicker
- Rivals boost too, and overheat like you do. Fire out of the exhausts shows who's boosting. On the real trails (`keen` in `stages.js`) they also boost out of bends and up hills, because there are few long straights
- Rivals ease off a little when they're ahead of you, and try a little harder when they're behind

### Towers, rock slides, avalanches, thin ice, forks and dust

These are in The Old Diggings, Thin Ice, Loose Ground and Deep Trouble, and any stage can ask for them. The top of `stages.js` says how.

- **Mine towers** come down across the road as the first truck gets near, and always leave a gap at one side. Drive into one and you roll
- **Avalanches** are rock slides on snow: the same rules and timing, with a loaded slope, blocks of snow and powder.
- **Rock slides** start when the first truck is about two and a half seconds away. Pebbles come first, then rocks, then a heap that covers the uphill half of the road for the rest of the race. A quick leader gets by before it lands. Everyone else goes round the outside, next to the drop. Clip the heap and you lose speed and the engine heats up. Hit it fast and you roll. Two yellow signs and a bare cliff show where one can happen
- **Thin ice** is a dark patch over half the road. It cracks under the first truck to reach it, gives way about a second later, and stays open. The leader gets across, and whoever follows on that side doesn't
- **Forks** put an island in the road. One side is shorter, but narrow and twisty. The sign shows which
- **Packed tracks** are a line of pressed snow or sand, faster than the loose stuff beside it
- **Dust** hangs behind every truck, so following close means driving blind. The computer's drivers pull out to one side of it
- **Flags** stand on a crest that hides a hole in the road, on the side that's still there

The numbers are `TRAPS` in `sim.js`, and the drawing is `look/hazards.js`. 

## Weather

It only falls on mountain stages.

| Weather | Stages | What it does |
| --- | --- | --- |
| Morning fog | Wet Sock Fork, Soggy Boot Crossing, Rubicon Springs | The road fades out about 100 to 120 m ahead, all stage long |
| Cloud on the summit | Surveyor’s Regret, Engineer Pass | A third of the way up, the mountains go first and then the road, down to about 100 m. It lifts near the end |
| Night | Hot Brake Grade, Devils Garden, Cold Coffee Pass, Crater Rim, Lantern Oil Trail, Ophir Pass, Hagerman Pass, Dusy Ershim | Headlights reach about 80 m |
| Snow | Old Grumbler Pass, Frozen Mustache Hill, Mirror Lake, Cold Coffee Pass, Black Bear Pass, Red Cone, Hagerman Pass | Falling snow and haze, to about 135 to 180 m, or 100 m in the blizzards on Cold Coffee and Hagerman Pass |

- Snow on the road, wherever it is, takes about a third off the tires' grip and 7% off the top speed
- Foggy stages, the new night stages and the snow stages have reflective posts along both edges, pale on the left and amber on the right
- The dash lights show bends, hills, jumps and rivers just as early as in clear weather, however little you can see
- Computer drivers aren't bothered by what they can't see. Only the snow slows them
- `air` in a look in `look/land.js` says how far you can see

Every stage has its own high score table, for the fastest time home. A stage without a table on the server just has no High scores button. Points would only tie, because a race has 40 at most. The game asks for your initials once, before the first race or in the lobby, and then your time goes in by itself after each stage. The Initials button, under Settings on the start screen, changes them, or turns that off. The shared picture and text lead with your time for the whole circuit and your overall place, and list each stage. The start screen shows your best time for the circuit. Every time comes from `minutes()`, to the hundredth, so it is the same everywhere. Two players on one keyboard aren't on the tables, and a truck that goes down with the road has no time.

There is no chance in the rules. The same driving always gives the same race.

## The circuits

| | Stages | What's different |
| --- | --- | --- |
| Home Roads | Cottonwood Creek, Grandpa’s Staircase, Wet Sock Fork | Green hills, red rock hairpins, then fords, elk and wooden bridges. The one to learn on |
| High Country | Nosebleed Notch, Surveyor’s Regret, Hot Brake Grade | Steep climbs over bare summits, long drops, and loose rock |
| High Water | Soggy Boot Crossing, Quickbottom Wash, Black Canyon | Rivers to cross, mud, wet sand, and a dark canyon |
| Big Air | Pancake Ridges, Potato Salad Hill, Scorpion’s Porch | Bare rock, short steep hills, and gaps to jump |
| Deep Winter | Frozen Mustache Hill, Mirror Lake, Cold Coffee Pass | Deep snow, ice, a lake with a crack to jump, and a pass in a blizzard at night |
| Fire Mountain | Cinder Hills, Devils Garden, Crater Rim | Black cinders, lava on both sides, gaps with lava in them, and falling ash |
| The Long Haul | Glamis Dunes, Echo Gullet, Old Grumbler Pass, Lantern Oil Trail | Four longer stages: dunes, canyon walls, a snowy pass, and a bit of everything by headlight |
| Canyon Country | Elephant Hill, Long Canyon, Fins and Things, Poison Spider Mesa | Real trails around Moab, Utah: rock steps, a long drop to the river, and jumps we added |
| The San Juans | Imogene Pass, Engineer Pass, Ophir Pass, Black Bear Pass | Real passes in Colorado, mostly downhill, in sun, cloud, dark and snow |
| Snow Line | Slate River, Red Cone, Hagerman Pass | Real Colorado roads: aspens and rivers, then deep snow, then a blizzard |
| Granite and Sand | Medano Creek, Rubicon Springs, Dusy Ershim | Real trails: creek and sand by the dunes, a climb in fog, and the Sierra at night |
| The Old Diggings | Quiet Canary Gulch, Argument Junction, Eat My Dust | Mine towers that fall across the road, a road that splits in two, and dust you can’t see through |
| Thin Ice | Second Gear Snowfield, Don’t Stop Lake, Breakup Season | One packed track through deep snow, ice that breaks, and flags on blind crests |
| Loose Ground | Heads Up Hollow, Loose Change Canyon, Gravity Always Wins | Shelf roads under hills that slide down onto them. Whoever gets there first has the whole road |
| Deep Trouble | Heavy Lid, Bring a Shovel, See You in Spring | Snowy shelf roads under slopes that avalanche onto them |
| The Scenic Route | Sunday Drive, Left at the Fork, The Short Cut | It has a secret. See below |

Canyon Country, The San Juans, Snow Line, and Granite and Sand follow the real trails, bend for bend, from public survey maps. [`track-credits.md`](../../track-credits.md) says where they come from and what we changed. Their `id`s end in `-trail`, and the campaign's start with `camp-`. The older stages that used those names were made up, and have new names but the same `id`s and score tables.

A stage is a list of straights `S` and bends `B` in `stages.js`. `assets/3d/road.js` explains what a piece can have: its ground, width, bridge, gap, walls or drops. Its `look` is one of the landscapes in `look/land.js`. Saved bests and score tables go by a stage's `id`, so never change one, or the road of a stage that's live. `sharp: 2` makes crests that trucks fly off.

### One long trip

A circuit is one drive. Past each finish, the road runs on through a cutting with a double bend and comes out at the next start. The cutting hides both landscapes from each other, so that's where the colors, sky, weather and light change over. The last stage ends on a village street (`look/town.js`).

- **Nothing about a stage changes.** Its road, clock, ghost, rules and score table are the same as when it's raced alone. For drawing, the next stage is moved and turned as one piece to meet the cutting. The rules never see that
- **The drive between isn't timed**, and the road doesn't fall. Everyone lines up at the next arch, and the usual countdown starts. Let go for 3 seconds and the truck drives itself, everyone does after 30, and nobody waits longer than 60. Skip, or N, goes straight there. Online, only the host has it
- **A small card shows the result** while you drive. Pausing shows all of it, with the high scores and starting over
- **The land is built a few milliseconds at a time**, from 900 m before the finish. All in one go it froze a phone for up to 3 seconds. Only two or three pieces of country are kept at once, and each is dropped once it's out of sight
- `HOT_JOINED.can` says which stages join. The Short Cut leads nowhere, because it ends in a river, and has no village for the same reason
- The campaign's stages are raced one at a time, and each leg's last one ends in a village

### The Scenic Route (spoilers)

It looks like the dullest circuit in the game, and it has to stay that way until the race starts. Its names and `about` lines give nothing away, and the drive behind the menu and in the lobby leaves out everything marked `secret` in `THINGS`. The runaway drive in an old family cartoon gave us the idea. Nothing in it is copied, so don't add its characters or songs.

- **Trees** with a tunnel through them, and **cabins** with a door at each end. Steer for the middle: hitting the side is like hitting a rock, and clipping it costs some speed. The doors open for everyone
- **Washing lines.** On one side of the road there are only socks. Anywhere else, somebody's pants cover your windscreen for 2.4 seconds, less if you swing the wheel. Rivals wear theirs on the roof. A line never runs out, so nobody online has to agree on who took what
- **The river.** The Short Cut finishes on a steep hill with a river at the bottom, and everybody drives into it. The time stops at the arch, before the water

They come in the same order on every stage: tree, cabin, washing. `gag` in `stages.js` puts one in the middle of a road piece, and `outing` keeps falls and rocks well away from it. `race.js` checks that.

## The campaign

Twenty stages in five legs, from easy to nearly unfair. Seventeen follow new stretches of real trails, and three borrow a road from another circuit, in worse shape. The order is ours: roughly how hard drivers say each trail is, then how hard the scripted players find it.

| Leg | Grade | Stages |
| --- | --- | --- |
| Shakedown | Easy | Cottonwood Creek, Slate River, Grandpa’s Staircase, Medano Creek |
| Back Roads | Moderate | Ophir Pass, Hagerman Pass, Long Canyon, Fins and Things |
| Low Range | Hard | Engineer Pass, Elephant Hill, Rubicon, Poison Spider Mesa |
| Thin Air | Severe | Imogene Pass, Red Cone, Dusy Ershim, Black Bear Pass |
| No Way Back | Extreme | Crater Rim, Imogene Pass in a blizzard, Dusy Ershim by night, Black Bear Pass |

- Each stage is a race of its own. Getting home in any place opens the next one
- It's for one person, and it has no high score tables yet. Your best place and time on each are saved
- The road itself is worn. `faces` in `campaign.js` says where and how. `FACES` in `../../assets/3d/drive.js` says what it does to a truck, and the Pickup minds it least

| Surface | Where | What it does |
| --- | --- | --- |
| Cracked | Old, dry roads | Potholes to steer round |
| Washboard | Graded dirt and sand | The truck skates in bends |
| Ruts | Mud and soft ground | Slower, and less grip |
| Stones | Passes and scree | Slower, less grip, and a rough ride |
| Ledges | Bare rock | Steps to climb or drop off |

## Today's race

Four new stages for every date, the same for everyone. The day changes at midnight in New York, and a race that began before then keeps its date.

- Three tries. One is used when the first stage starts, and leaving or starting over ends it. After three, it can be driven for fun
- The score is the time for all four stages. If the road catches you on any of them, there's no time
- The vehicle is picked before each try and kept for all four stages
- Each date has a table of its own, `no-way-back-daily-2027-01-15`, which shows the vehicle and which try it was
- From the second try on, a pale truck drives your best run of that day beside you. It's only a picture: nothing can hit it, and it fades as you catch it. After each stage, a line says how you did against it. The browser keeps the last seven days' runs, and nothing is sent. `ghost()` in `game.js` plays it back. Friends' races have none
- Past days, back to the first, can be raced as often as you like and keep your own best. `?day=2027-01-15` opens one, and it's in the shared link. A date that isn't there opens today
- Friends, online or on one keyboard, can race a day once the host has reached its results or used all three tries. Those races use no tries and go on no table. Guests don't need to have raced it
- Online, only the date is sent, and everyone builds the roads from it

**Past days must never change,** because people have times on them. To make better days, start a new version from a later date. Every date is raced ahead of time by `tests/daily.js`, which makes unfair stages again and saves that in `ROLLS`. It complains when fewer than six months are left.

## The vehicles

Pick any vehicle in any of eight colors and five finishes: matte, gloss, metallic, brushed and muddy. A finish is only for looks. Rivals drive the others, and never share your color.

| | Good | Bad |
| --- | --- | --- |
| Jeep | Quickest round the bends | Slowest on the straights |
| Wagon | Fastest on the straights | Runs wide in the bends |
| Pickup | Shrugs off crashes and rough ground | Its boost overheats soonest |
| Cruiser | Boosts for longest | Light, so others shove it about |
| Van | Heavy, and barges others aside | Slow to pick up speed |

`drive.js` checks that none is more than 4.5% quicker than another over a stage, or 5.5% where hills are steep. A stage that fails is raced twice more with slightly different starts, because one bump in the pack can decide a race.

## Racing online

Play together, then Host a game, gives a join code and an invite link. Everyone picks a truck and color in the lobby, and the host picks the circuit. Friends press Ready in the lobby, and the host can start once they all have. The host can also remove someone there. Two friends can drive the same vehicle, but never in the same color: whoever is first on the list gets it.

- `../../assets/together.js` gets everyone into the game
- Every device runs the whole race, and only what people press is sent ([`../../assets/rewind.js`](../../assets/rewind.js)). Your own truck answers at once. The others are guessed to carry on as they were, and a wrong guess winds the race back a moment and runs it again
- The clock that puts the presses in order is our play server's (`/tick` in convoy-scores). The server's steps also come over a data channel through our relay, so one lost packet doesn't hold up the rest. If the server can't be reached, the host's browser keeps the time instead
- The rules have to give the same result on every device, to the last digit. So they have no chance in them, and use `CONVOY_ROAD.sin` and `cos`, never `Math.sin`, `cos`, `pow` or `hypot`. Anything a step changes must be in `save` and `load` in `crew.js`. `tests/rewind.js` checks both
- Pausing doesn't stop the race for anyone else. If someone leaves, or the host's page is hidden, the computer drives for them until they're back
- Friends can join a race that's already going, by taking over a rival. A time the computer helped with isn't a best time, and can't go on the high score tables
- Between stages everyone drives on together, and the host can skip ahead. The host says when the next stage starts, and someone who joins or comes back on the way lands on the same road, or at the next start
- Raise `version` in `game.js` if the messages change

## Clock and units

The plate in the corner shows your place, the time since the start line to a tenth, and how far is left. When you're home, it stops at your time.

The dash has two gauges: speed on the left, with the number inside, and engine heat on the right. `draw.js` draws both and leaves `v.dial`, where `game.js` writes the number. Two warning lights sit between them, seen through the top of the steering wheel, like the ones on an old dash. The left one lights red with a picture of what's in the way or underfoot: a rock, a log, an elk, a jump, a river, ice, a steep hill, the road giving way, or being stuck. The right one lights white with the bend you're in or coming to, and with a flag for the last 200 metres or so. Off, each shows a faint picture. There are no words or distances, so a new kind of note needs an icon that reads on its own. `draw.js` draws the housings and leaves `v.lamps`, and `game.js` lays the lights over them, cut to what shows inside the wheel's rim. The wheel only turns about 35 degrees, so its spokes stay mostly clear of them. Upright phones, small sideways ones and everything else each have their own sizes (`fit` in `cab()`). `play.js` checks that the wheel hides neither light when it's straight, and that every note lights the right one. The speed gauge ends at 100 mph or 160 km/h, which are nearly the same, so one needle suits both.

Speeds are in mph, and distances in feet and miles. The Units button on the start and pause screens changes them to km/h, meters and kilometers. It's remembered. The rules only use meters and seconds.

## What you see and feel

- **Shadows** are flat dark patches: one under every truck and thing in the road, laid fresh each frame by `draw.js`, and one under each tree and rock, built into the ground by `land.js`. A truck's shrinks as it jumps.
- **The look** is a flat poster with real light. Ground and rock are plain color with a few large, close tones: layers in canyon walls, ripples in sand. By day everything casts a cool, crisp shadow, far hills fade in layers, and the sky has bands and flat clouds. Kinds of ground mix where they meet, and ruts, rocks and water fade in and out over several meters. Only the truck finishes use pictures. [The look folder](#the-look-folder) explains it.
- **The mirror** is part of the truck: it hangs from the roof and tilts with it, and the air freshener hangs from the mirror. The page only says where there's room for it (`v.mirror`)
- **Landmarks** give you something to steer by: a mine tower, a fire lookout, a stone arch, a lava spire or a ruin, one or two a stage, well off the road. `SIGHTS` in `draw.js` says which land gets which. About half the trees are another shape of the same kind
- **People** watch from the start, the finish, the jumps and the sharpest bends, with chairs, canopies, a camper and old tires. They're only for looks, and nothing can hit them. They stand well off the road, only on flat, dry ground, and a stage always has the same crowd. The Scenic Route has none, to keep its secret.
- **Tire tracks** stay in snow, sand and mud until the road under them falls. `SOFT` in `draw.js` has their colors.
- **Speed lines** run along the edges of the view while boosting.
- **Sides:** the nearest rival's engine, and other trucks' horns and crashes, come from the side they're on. With two people on one screen, everything stays in the middle.
- **Shaking:** controllers shake for crashes, landings, mud and rough ground, and Android phones give a short buzz for the big ones. iPhones don't let a web page buzz.

With less motion set, there are no speed lines, shaking or buzzing.

## Controls

| | Keyboard | Two on one keyboard | Touch | Controller |
| --- | --- | --- | --- | --- |
| Steer | A D or left and right | A D, and left and right | Slide a thumb on the left | Left stick |
| Gas | W or up | W, and up | Automatic | Right trigger |
| Brake | S or down | S, and down | Brake | Left trigger |
| Boost | Space or Enter | Space, and Enter | Boost | A |
| Honk | H | H, and / | Honk | X or B |
| Pause | P or Escape | the same | Button | Menu |
| Mute | M | the same | Button | View |

## Replays

"Share replay" on the end screen sends the race to our score server and gives back a link with a six-letter code: `?replay=CODE`. Anyone who opens it can watch the race from any truck, from its seat or from behind, at any speed. Nothing is sent until the button is pressed. Without our server there's no button, and an old link says the replay can't be fetched.

- `replay.js` (`HOT_REPLAY`) records and packs. It keeps **what happened, not the key presses**: where every truck was ten times a second, the falling road, wrecks, boosts, traps that went off, things that were hit and moments that make a sound. So a replay looks the same in every browser, and still plays after the rules change. It never runs the rules.
- `replay-player.js` (`HOT_PLAYER`) is the player, its bar and the Share replay button. `replay.css` is their look. `game.js` lends it what it needs at the end of the file.
- **Each stage is recorded by itself,** with its id and a fingerprint of its road. If a road changes, its old replays say so and won't play.
- **Size:** each number is rounded, kept as the change from the one before, and squeezed with the browser's `CompressionStream`. A stage is about 9 to 14 KB, a circuit of three 28 to 43 KB, and one of four 38 to 56 KB. Browsers without it send 100 to 205 KB, and the server squeezes it.
- **The server removes a replay** once nobody has watched or shared it for a year.
- **The format has a version number,** first thing in the file. Raise `VERSION` when the layout changes, and keep reading the old one. Only add to the ends of the lists of events and reasons, because replays store places in them.
- Replays hold no names, initials or join codes, only vehicles, paints and which trucks had a person in them. Everything read back is checked against limits, and none of it goes in the page as HTML.
- Watching: Space or P plays and pauses, the left and right arrows skip five seconds, C changes the camera, and 1 to 5 pick a truck.

## Tests

**`node games/no-way-back/tests/all.js` runs everything**, several at once, and leaves out whatever passed before with the same files. Add `--all` to run it all, which you should do before a release, or names to run only those, such as `all.js play online`. It closes any browser a test leaves behind. How it works is in [`docs/shared-files.md`](../../docs/shared-files.md#fast-tests).

A new test needs its line in `all.js`, or it won't be run. `drive.js`, `campaign.js`, `replay.js`, `rewind.js`, `line.js` and `scores.js` with `PART=limits` are plain Node. The rest need Playwright, and `online.js` and `today-online.js` need `npm install peer`.

- `drive.js`: checks every road, then races it with good, average, clumsy and lazy players. Run it after any change to `sim.js`, `stages.js` or `assets/3d/`. `STAGE=elephant` runs one stage, which is much quicker. `STAGE=mountains` checks only the rivers, jumps and hills: that everyone can cross them, and that they matter
- `campaign.js`: the same checks for the campaign, and that it gets harder from leg to leg. `campaign.js poison` runs one stage and `campaign.js 3` one leg. All of it takes several minutes. `race.js` is what this and `drive.js` run on
- `campaign-screens.js`: the campaign on the real page: opening stages, losing, the end, blocked storage, all 20 stages and every size
- `same.js`: prints one line for each stage from a scripted race. If a line changes, so has the stage, and its high scores are no longer fair
- `joined.js`: every road between two stages meets both of them, keeps clear of their land, and gets everyone in line, whatever they do (2 seconds)
- `trip.js [folder] [size]`: a whole circuit on the real page as one drive, with how long the frames take. The top of the file lists the sizes
- `play.js`: plays a circuit on the real page at seven sizes, with keys and touches, and then every circuit from start to finish. `play.js [folder] phone` runs one size, and `play.js [folder] circuits` only the circuits
- `online.js`: four devices race a whole circuit over real connections, with a slow phone, lost messages, nonsense, and people leaving, coming back and joining late. Add `DELAY=150` for a slow network. `online-lib.js` is what it runs on
- `rewind.js`: copies of a race over a pretend bad network, which must end up identical. `all` tries every stage
- `line.js`: a host and guests with no page, with someone joining late, leaving and coming back. `PLAY=http://localhost:8099` also races through a real play server
- `online-traps.js`: two devices on a stage with falling towers, which must come down at the same moment on both. `CIRCUIT=loose-ground` does the same for rock slides, and `CIRCUIT=deep-trouble` for avalanches
- `today.js`: Today's race on the real page with a pretend clock: tries, midnight, past days, bad links, blocked storage and every size
- `today-online.js`: friends on a day's race, with a late joiner and reloads
- `daily.js`: the dates, and that no past day has changed. The top of the file says how to race days ahead
- `pad.js`: the same page with a pretend controller
- `scores.js`: being asked for initials once, races that end on the high score tables, and the tables' limits. A new or changed stage needs its line in `boards.json` in convoy-scores, with a `least` about 12% under the fastest scripted time
- `canyon.js [days]`: canyon walls face the road and nothing shows through them, on every stage and a year of daily ones (20 seconds)
- `edges.js [days] [first day]`: the country never looks hollow. Its ground stops 130 m from the road, and must go down to a valley before that, on every stage and 20 daily ones (30 seconds)
- `models.js`, `sound.js`: every model is solid and faces the right way, and every sound plays and stops
- `elk.js`: elk keep their feet on the ground and never walk off a cliff
- `feel.js`: shadows, tire tracks, speed lines, a shaking controller and a buzzing phone (15 seconds)
- `replay.js`: records every circuit, packs it, and checks that it plays back as it happened, that damaged ones are refused, and how big they are (10 seconds)
- `replay-watch.js`: shares a race by code and watches it in another browser, with bad codes, no server and every size (a minute). Its top line says how to use our real server
- `picture.js`: makes the front page's `picture.png` from real play

Two renderers on one page can't share the trucks, so a test that draws for itself must not load `game.js`.

Recordings come from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`), and the rest is made in code. The game was first called Hot Seat, so saved data uses keys that start with `hot-seat-`, the code's shared names start with `HOT_`, and `../hot-seat/` sends old links here.

## The look folder

`look/` is how this game looks, and no other game loads it, so it's safe to change. It builds on the shared trucks and shapes in `assets/3d/models.js`.

| File | Global | What it does |
| --- | --- | --- |
| `models.js` | `HOT_MODELS` | The shared shapes, plus this game's own: the elk, the mirror and its air freshener |
| `gl.js` | `HOT_GL` | The renderer: poster colors, shadows, layered haze, outlines and truck finishes |
| `props.js` | `HOT_PROPS` | More rocks, in any color: `get(name, { rock, top })`. Without it, the scenery has only the plain boulder. Also people and things for the roadside: `fan`, `fanup`, `chair`, `canopy`, `camper`, `tires` and `flagstand`, with their own `jacket`, `cap`, `cloth` or `paint`. `crowd()` in No Way Back's `draw.js` shows how to find room for them. Trees (`pineslim`, `pineold`, `aspentall`, `aspenpair`, `oakwide`, `oakwind`, `snag`, `fallen`), landmarks (`headframe`, `lookout`, `stonearch`, `lavaspire`, `ruin`) and the start `gate`. Not used yet: `minetower`, `mineshed`, `forksign`, `puffsmall`, `puff`, `puffbig`, `floe1` to `floe4`, `icecracks` |
| `elk.js` | `HOT_ELK` | The elk's legs and how it walks, trots and stands on the ground under it |
| `village.js` | `HOT_VILLAGE` | Houses, a chapel, a water tower and street things: `get(name, look)`. Without it, the village is plain boxes |
| `town.js` | `HOT_TOWN` | Puts them along the road where a circuit ends, with room to drive, and lit windows at night |
| `hazards.js` | `HOT_HAZARDS` | Falling towers, rock slides, thin ice, forks, packed tracks and dust |
| `avalanche.js` | `HOT_AVALANCHE` | The same as `slide.js`, in snow, for snowy stages |
| `slide.js` | `HOT_SLIDE` | The rock slide's cliff, rocks, heap and sign, in each landscape's colors. `fall(t)` says where every rock is, seconds after it starts |
| `land.js` | `HOT_LAND` | The country around a road, in any of its `LOOKS`: hills, dunes, canyon, snow, frozen lake, volcano and more |

- **A picture inside a picture**, such as a mirror or a screen: `R.through(pane, see, x, y, w, h, color)` makes everything drawn next show only inside the pane, whatever its shape or tilt, until `R.whole()`. `HOT_MODELS.rearview(w, h, rim, up)` makes a mirror and its pane.
- **The poster look** is flat color, with depth from light and distance rather than texture. `HOT_GL.load(R, size)` turns it on, with `size` as the shadow map's width: 1024 on phones, 2048 elsewhere. Each kind of ground gets one quiet second tone in large shapes, such as layers in rock and ripples in sand. `STUFF` in `gl.js` lists the kinds, and a look's `stuff` in `land.js` picks four: two for the ground, one for its patches and one for the road. Surfaces mix along a crisp, wandering edge.
- **We tried painted textures on the ground and took them out.** Grain next to flat trucks looked like two games at once, and splotchy. Add detail with shapes and outlines instead, keep tones close together, and never use noise or anything like a photo.
- **Shadows** are real by day: `R.shadows(...)` draws what the sun sees, and the ground, rocks and walls look themselves up in it. Trucks and other things that move get `R.pressed(...)`, which lays their own shape on the ground. Shadows are cooler, not just darker. At night, and without the look, the old ovals are used.
- **Haze** goes through a middle color on the way to the sky, so far hills separate into layers. Set `mid` on the view to use it. `LAND.build(stage, road, models, { poster: true })` adds the banded sky and flat clouds.
- **Finishes** are how a truck's paint shines: gloss, metallic, brushed or muddy, and matte for none. `COATS` in `gl.js` has them. Only painted parts take one, which `models.js` marks as `paint`.
- `R.faint(items, view, much)` draws things see-through as one shape, such as No Way Back's ghost.
- For flat, see-through marks on the ground, such as shadows and tire tracks, make room with `flats(n)`, fill places with `set`, and draw them all at once with `lay`. Do it after the ground and before anything on it.
- A new landscape is a new entry in `LOOKS`, made from one that's there with `like(base, changes)`.
- A look's `air: air(color, from, over, options)` is fog or falling snow: everything is clear up to `from` meters, then fades to `color` in flat steps over the next `over`. `hide` (0 to 1) takes away the far mountains. `bank: [from, to]`, as shares of the stage, makes it a cloud that's driven into and out of again. It's only looks, so the rules never know.
- `marks: true` puts reflective posts along both edges of the road. `night: true` leaves only the headlights.
- The renderer hears about the air from the sky: `flat()` takes it from the mesh it's given, and draws it with the first `solid()`, which knows where the eye is. So draw the sky first, then at least call `solid()`.
