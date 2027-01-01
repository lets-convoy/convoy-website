// What Supply Line is made of: goods, buildings and regions, all as data. The rules that use them are in sim.js.
(function (root) {
  'use strict';

  // color is the load on a truck. The icons are in draw.js, under the same names.
  var GOODS = {
    timber: { name: 'Timber', color: '#7E4A26' },
    plank: { name: 'Planks', color: '#E0A23A' },
    stone: { name: 'Stone', color: '#C3D0D6' },
    ore: { name: 'Ore', color: '#A3352A' },
    steel: { name: 'Steel', color: '#6F8894' },
    sand: { name: 'Sand', color: '#EAD59A' },
    glass: { name: 'Glass', color: '#7CC0BE' },
    clay: { name: 'Clay', color: '#B98A6A' },
    brick: { name: 'Bricks', color: '#C4633C' },
    wheat: { name: 'Wheat', color: '#D9B44A' },
    bread: { name: 'Bread', color: '#B5793A' },
    engine: { name: 'Engines', color: '#4F7F86' },
    lamp: { name: 'Lamps', color: '#F0C75E' }
  };

  // makes: what comes out. from: what one of them uses up. every: seconds to make one. room: how many of each good fit.
  // on: the kind of spot it can be built on.
  var BUILDINGS = {
    logging: { name: 'Timber camp', on: 'forest', makes: 'timber', every: 1.9, room: 8 },
    quarry: { name: 'Quarry', on: 'rock', makes: 'stone', every: 1.9, room: 8 },
    mine: { name: 'Ore mine', on: 'seam', makes: 'ore', every: 1.9, room: 8 },
    sandpit: { name: 'Sand pit', on: 'dune', makes: 'sand', every: 1.9, room: 8 },
    sawmill: { name: 'Sawmill', on: 'pad', makes: 'plank', from: { timber: 1 }, every: 1.7, room: 8 },
    smelter: { name: 'Smelter', on: 'pad', makes: 'steel', from: { ore: 1, timber: 1 }, every: 2.1, room: 8 },
    glassworks: { name: 'Glassworks', on: 'pad', makes: 'glass', from: { sand: 1, timber: 1 }, every: 2.1, room: 8 },
    claypit: { name: 'Clay pit', on: 'clay', makes: 'clay', every: 1.9, room: 8 },
    kiln: { name: 'Kiln', on: 'pad', makes: 'brick', from: { clay: 1, timber: 1 }, every: 2.1, room: 8 },
    farm: { name: 'Farm', on: 'field', makes: 'wheat', every: 1.9, room: 8 },
    bakery: { name: 'Bakery', on: 'pad', makes: 'bread', from: { wheat: 1, timber: 1 }, every: 2.1, room: 8 },
    engineshop: { name: 'Engine shop', on: 'pad', makes: 'engine', from: { steel: 1, plank: 1 }, every: 2.4, room: 8 },
    lampworks: { name: 'Lampworks', on: 'pad', makes: 'lamp', from: { glass: 1, steel: 1 }, every: 2.4, room: 8 },
    crossing: { name: 'Bridge site', on: 'crossing', cross: true }, // A bridge of the player's own. sim.js says what it takes.
    site: { name: 'Building site', on: 'site', site: true } // Each region says what is being built there.
  };
  var SPOTS = {
    forest: { name: 'Forest' }, rock: { name: 'Rock face' }, seam: { name: 'Ore seam' }, dune: { name: 'Sand dune' }, clay: { name: 'Clay bank' }, field: { name: 'Wheat field' }, pad: { name: 'Building plot' }, site: { name: 'Building site' }, crossing: { name: 'Bridge site' }
  };

  // A region is four tiles of land, in two rows of two. at says where each one goes: column, then row. They open one by one,
  // each when what is being built on the one before is done. Every tile has its own map, its own thing to build and its own stages.
  // When all four are done the land goes on growing: land.js makes the rest.
  // lacks: spots on its map that stay bare, so those goods have to come from older land. It keeps the old land in use.
  // rich: what is dug faster there. anew: what the tile is in new games. Games that had it open already keep what it was.
  // The first tile's lessons and the demo count from its own corner. The code at the end puts it all together.
  //
  // The map, back row first. . open ground  ^ peak  t pines  ~ water  - far bank
  // F forest  R rock face  O ore seam  S sand dune  C clay bank  W wheat field  P plot  B what is being built
  // Roads can cross open ground, and run up to any spot. A finished bridge is a road, so what lies past it can be reached.
  // project is what gets built, drawn in draw.js. thing is its name in a sentence, done and won say it is finished.
  // A stage is what it needs next. trucks join when it starts, and unlock lists the tools and buildings it brings.
  // par is a good time for the stage in seconds. Lessons come one at a time, each until it is done: built, road or trucks
  // name the kinds of building it is about, and ok just needs reading.
  var REGIONS = [
    {
      id: 'gorge', name: 'Ochre Gorge', look: 'ophir', done: 'all 4 built', won: 'Ochre Gorge is thriving',
      goal: 'Draw the roads and send the trucks. Bridge the river, grow a camp into a city, and build a railway through the canyon.',
      grand: { project: 'railway', a: 'the canyon railway', done: 'canyon railway running', won: 'The canyon railway is running', cheer: 'All aboard for everywhere.', names: ['Grading', 'Tracks', 'Engine shed', 'Station', 'First train'] },
      overpasses: 3, // For each piece of land.
      tiles: [
        {
          name: 'Home Valley', at: [0, 1], project: 'bridge',
          thing: 'bridge', done: 'bridge open', won: 'The bridge is open', cheer: 'Here they come.',
          hello: 'Bridge the river. The crew needs supplies.',
          map: [
            '----...----',
            '~~~~~~~~~~~',
            '~~~~~~~~~~~',
            '.....B.....',
            '...........',
            '..^^.t.^^..',
            'O.........F',
            '...P...P...',
            '.t...^...t.',
            '...........',
            '.F...P...R.',
            '...t....t..'
          ],
          stages: [
            { name: 'Footings', needs: { plank: 10 }, trucks: 5, par: 100, unlock: ['road', 'remove', 'logging', 'sawmill'], lessons: [
              { say: 'Tap the forest to set up a timber camp.', built: 'logging', at: [1, 10] },
              { say: 'Now tap a plot to build a sawmill. It turns timber into planks.', built: 'sawmill', at: [3, 7] },
              { say: 'Draw a road: press on the camp and drag to the sawmill.', road: ['logging', 'sawmill'] },
              { say: 'Tap the camp and give it 2 trucks. They load, deliver and come back on their own.', trucks: ['logging', 'sawmill', 2] },
              { say: 'Draw a road from the sawmill to the bridge.', road: ['sawmill', 'site'] },
              { say: 'Tap the sawmill and send the other trucks to the bridge.', trucks: ['sawmill', 'site', 2] }
            ] },
            { name: 'Piers', needs: { plank: 14, stone: 14 }, trucks: 4, par: 140, unlock: ['quarry'], lessons: [
              { say: '4 more trucks. The piers need stone: tap the rock face to open a quarry.', built: 'quarry', at: [9, 10] },
              { say: 'Give the quarry a way to the bridge. It can join a road you already have.', road: ['quarry', 'site'] },
              { say: 'Tap the quarry and send trucks to the bridge.', trucks: ['quarry', 'site', 2] }
            ] },
            { name: 'Deck', needs: { plank: 34, stone: 26 }, trucks: 5, par: 230, unlock: ['oneway'], lessons: [
              { say: '5 more trucks. Trucks wait their turn where roads meet, so watch for red numbers.', ok: true },
              { say: 'New tool: One-way. Tap a road and both lanes run the same way, so it carries twice as much. Leave a way back.', ok: true }
            ] },
            { name: 'Towers', needs: { steel: 24, stone: 24 }, trucks: 7, par: 170, unlock: ['mine', 'smelter', 'overpass'], lessons: [
              { say: '7 more trucks. The towers need steel. Tap the ore seam to open a mine.', built: 'mine', at: [0, 6] },
              { say: 'Build a smelter on a plot. It makes steel from ore and timber.', built: 'smelter', at: [7, 7] },
              { say: 'New tool: Overpass. Draw across a road to go over it, or tap a crossroads. No turning there, so nobody waits.', ok: true },
              { say: 'Bring ore to the smelter.', road: ['mine', 'smelter'] },
              { say: 'It needs timber too. There is a second forest, nearer.', road: ['logging', 'smelter'] },
              { say: 'Now a road for the steel, from the smelter to the bridge.', road: ['smelter', 'site'] },
              { say: 'Send ore trucks to the smelter.', trucks: ['mine', 'smelter', 1] },
              { say: 'Send timber trucks to the smelter.', trucks: ['logging', 'smelter', 1] },
              { say: 'Send steel to the bridge.', trucks: ['smelter', 'site', 1] }
            ] },
            { name: 'Cables', needs: { steel: 60, plank: 50, stone: 40 }, trucks: 9, par: 380, unlock: [], lessons: [
              { say: '9 more trucks for the last and biggest order. More trucks only help if the roads can carry them.', ok: true }
            ] }
          ]
        },
        {
          name: 'North Bank', at: [0, 0], project: 'watertower', lacks: 'RO', rich: 'timber',
          thing: 'water tower', done: 'water tower full', won: 'The water tower is full', cheer: 'Nobody goes thirsty.', hello: 'Your bridge is a road now. Build a water tower. There is only timber here, so stone and steel come from Home Valley.',
          map: [
            '.^...t...^.',
            '...F.....R.',
            '........^..',
            '.P...B...t.',
            '...........',
            't....^..P..',
            '...........',
            '.O..t.....F',
            '...........',
            '..^...^..t.',
            '........^..',
            't.........t'
          ],
          stages: [
            { name: 'Legs', needs: { plank: 30, stone: 30 }, trucks: 4, par: 200, unlock: [], lessons: [
              { say: '4 more trucks, and the ones that built the bridge are free. Your quarry, mine and smelter back home have work again.', ok: true },
              { say: 'It’s a long way. Trucks go faster on one-way roads, so try a loop on each side of the bridge: one road out, another back. The bridge stays two-way.', ok: true }
            ] },
            { name: 'Tank', needs: { steel: 34, plank: 20 }, trucks: 4, par: 210, unlock: [], lessons: [
              { say: 'Everything comes over one bridge. Where busy roads cross on either side of it, an overpass saves the wait.', ok: true }
            ] }
          ]
        },
        {
          name: 'Dune Flats', at: [1, 0], project: 'station', lacks: 'F', rich: 'sand',
          thing: 'station', done: 'station open', won: 'The station is open', cheer: 'All aboard.', hello: 'There is sand for the windows, but no timber and no ore. Bring those from older land.',
          map: [
            '..^....t...',
            '.....S....^',
            '.t.........',
            '....^...P..',
            '.F.........',
            '......B....',
            '..t......S.',
            '.....^.....',
            '.P.......t.',
            '....t..P...',
            '.......^...',
            '^....R....F'
          ],
          stages: [
            { name: 'Platform', needs: { stone: 40, plank: 30 }, trucks: 4, par: 230, unlock: [], lessons: [] },
            { name: 'Station house', needs: { glass: 30, steel: 24, plank: 20 }, trucks: 4, par: 260, unlock: ['sandpit', 'glassworks'], lessons: [
              { say: '4 more trucks. Windows need glass: open a sand pit on a dune, and a glassworks on a plot. It takes sand and timber.', ok: true }
            ] }
          ]
        },
        {
          name: 'East Bend', at: [1, 1], project: 'townhall', lacks: 'O', rich: 'stone',
          thing: 'town hall', done: 'town hall open', won: 'The town hall is open', cheer: 'The gorge has a town.', hello: 'Back over the river. Finish the town with a hall.',
          map: [
            '-----------',
            '~~~~~~~~~~~',
            '~~~~~~~~~~~',
            '...t....^..',
            '......P....',
            '.^.......R.',
            '....B......',
            '..t.....O..',
            '.......^...',
            '.P..F......',
            '......t..P.',
            '.^.......t.'
          ],
          stages: [
            { name: 'Walls', needs: { stone: 50, plank: 40 }, trucks: 4, par: 270, unlock: [], lessons: [
              { say: 'This land joins the valley where you started, so steel can come from there. Glass will have to come over the bridge.', ok: true }
            ] },
            { name: 'Dome', needs: { steel: 40, glass: 24, stone: 30 }, trucks: 5, par: 320, unlock: [], lessons: [] }
          ]
        }
      ],
      // The busy network behind the start screen.
      demo: {
        build: [['logging', 1, 10], ['sawmill', 3, 7], ['quarry', 9, 10], ['mine', 0, 6], ['logging', 10, 6], ['smelter', 7, 7]],
        roads: [[1, 10, 2, 10, 2, 7, 3, 7], [3, 7, 3, 6, 1, 6, 1, 3, 5, 3], [9, 10, 9, 9, 8, 9, 8, 6, 9, 6, 9, 3, 5, 3], [10, 6, 10, 7, 7, 7], [0, 6, 1, 6], [3, 6, 4, 6, 4, 7, 7, 7], [7, 7, 7, 6, 6, 6, 6, 4, 5, 4, 5, 3]],
        trucks: [[1, 10, 3, 7, 4], [3, 7, 5, 3, 6], [9, 10, 5, 3, 7], [0, 6, 7, 7, 5], [10, 6, 7, 7, 3], [7, 7, 5, 3, 5]]
      },
      par: [2700, 3800]
    },
    {
      // Snow, with a frozen-edged lake in the way. The site is in the middle, so roads come at it from every side.
      id: 'frost', name: 'Frostpine Pass', look: 'frost', done: 'all 4 built', won: 'Frostpine Pass is complete',
      goal: 'Snow, peaks and a lake in the way. Start with an observatory, grow a camp into a city, and build a resort at the summit.',
      grand: { project: 'resort', a: 'the summit resort', done: 'summit resort open', won: 'The summit resort is open', cheer: 'Every room is taken.', names: ['Terrace', 'Hotel', 'Roof', 'Ski lift', 'Opening night'] },
      overpasses: 3, // For each piece of land.
      bays: 6, // Trucks that can work from one building (see sim.js). Trucks come slowly too. had: what a step brought before that.
      tiles: [
        {
          name: 'Lakeside', at: [0, 0], project: 'observatory',
          // More to build on the same land. The last thing on every piece of land has to be kept supplied (see steady in sim.js).
          also: [{
            name: 'Lakeside', spot: [10, 8], project: 'icerink', part: true, thing: 'ice rink', done: 'ice rink open', won: 'The ice rink is open', cheer: 'Mind your ankles.', hello: 'Now an ice rink by the lake. Once it’s built, keep it supplied.',
            stages: [
              { name: 'Boards', needs: { plank: 30, stone: 24 }, trucks: 1, had: 3, par: 150, unlock: [], lessons: [] },
              { name: 'Keep it frozen', needs: { plank: 48, steel: 16 }, steady: 16, trucks: 0, par: 200, unlock: [], lessons: [
                { say: 'This one uses supplies all the time. It only counts while everything keeps coming, and waits whenever something runs out.', ok: true }
              ] }
            ]
          }],
          thing: 'observatory', done: 'observatory open', won: 'The observatory is open', cheer: 'Clear skies tonight.',
          hello: 'Build an observatory in the snow. Mind the lake.',
          map: [
            't..F..^...t.',
            '........R...',
            '^..P..t...^.',
            '......^.....',
            '.^~~~.......',
            '..~~~~..P..O',
            '..~~~..B....',
            '.t..~.......',
            '......^..t..',
            '.P...^......',
            '...t....P...',
            '.F....R...^.'
          ],
          stages: [
            { name: 'Foundations', needs: { stone: 20, plank: 10 }, trucks: 8, par: 110, unlock: ['road', 'remove', 'oneway', 'logging', 'sawmill', 'quarry'], lessons: [
              { say: 'The foundations need stone and planks. There are two forests and two rock faces, so pick a side of the lake.', ok: true }
            ] },
            { name: 'Walls', needs: { stone: 40, plank: 30 }, trucks: 6, par: 160, unlock: ['overpass'], lessons: [
              { say: '6 more trucks, and overpasses. The site has four sides, and a truck can use each of them at once.', ok: true }
            ] },
            { name: 'Dome', needs: { steel: 28, plank: 24 }, trucks: 7, par: 190, unlock: ['mine', 'smelter'], lessons: [
              { say: '7 more trucks. The dome needs steel: ore from the seam, and timber from right across the map.', ok: true }
            ] },
            { name: 'Telescope', needs: { steel: 60, stone: 50, plank: 30 }, trucks: 9, par: 310, unlock: [], lessons: [
              { say: '9 more trucks for the telescope, the biggest order here.', ok: true }
            ] }
          ]
        },
        {
          name: 'Timberline', at: [1, 0], project: 'lodge', lacks: 'RO', rich: 'timber',
          also: [{
            name: 'Timberline', spot: [7, 11], project: 'lodge', part: true, thing: 'ski lodge', done: 'ski lodge open', won: 'The ski lodge is open', cheer: 'The fire is lit.', hello: 'Now over the bridge: build a ski lodge on the far side, and keep it supplied.',
            stages: [
              { name: 'Frame', needs: { plank: 30, steel: 16 }, trucks: 1, had: 3, par: 150, unlock: [], lessons: [] },
              { name: 'Keep the fire lit', needs: { plank: 64, stone: 48 }, steady: 16, trucks: 0, par: 200, unlock: [], lessons: [] }
            ]
          }],
          anew: {
            project: 'bridge', down: true, thing: 'bridge', done: 'bridge open', won: 'The bridge is open', cheer: 'Over the ice we go.',
            hello: 'A cold river cuts off the ridge, so build a bridge. There is only timber here: stone and steel come from Lakeside.',
            map: [
              '..t....^....',
              '.....P....F.',
              '.^..........',
              '......t...^.',
              '.F..........',
              '........mm..',
              '..P....mmm..',
              '......B..m..',
              '~~~~~~~~~~~~',
              '~~~~~~~~~~~~',
              '~.........t.',
              '~..t.....^..'
            ],
            stages: [
              { name: 'Piers', needs: { stone: 40, plank: 30 }, trucks: 2, had: 4, par: 210, unlock: [], lessons: [
                { say: '2 more trucks, and the ones that built the observatory are free again. Lakeside’s quarries have work to do.', ok: true },
                { say: 'It’s a long way. Trucks go faster on one-way roads, so try a loop: one road out and another back.', ok: true },
                { say: 'Mud! Trucks crawl through it at half speed. Go around it, or tap a road in the mud to lay gravel.', ok: true }
              ] },
              { name: 'Span', needs: { steel: 30, plank: 30 }, trucks: 2, had: 4, par: 230, unlock: [], lessons: [] }
            ]
          },
          thing: 'ski lodge', done: 'ski lodge open', won: 'The ski lodge is open', cheer: 'The fire is lit.', hello: 'Build a ski lodge. There is only timber here, so stone and steel come from Lakeside.',
          map: [
            '..t....^....',
            '.....P....F.',
            '.^..........',
            '......t...^.',
            '.F..........',
            '.....B...~~.',
            '........~~~.',
            '.R.......~..',
            '...^........',
            '.......P..t.',
            '.t.......O..',
            '....^..R....'
          ],
          stages: [
            { name: 'Frame', needs: { plank: 40, stone: 30 }, trucks: 2, had: 4, par: 210, unlock: [], lessons: [
              { say: '2 more trucks, and the ones that built the observatory are free again. Lakeside’s quarries have work to do.', ok: true },
              { say: 'It’s a long way. Trucks go faster on one-way roads, so try a loop: one road out and another back.', ok: true }
            ] },
            { name: 'Roof', needs: { plank: 40, steel: 24 }, trucks: 2, had: 4, par: 230, unlock: [], lessons: [] }
          ]
        },
        {
          name: 'Signal Ridge', at: [1, 1], project: 'mast', lacks: 'F', rich: 'ore',
          also: [{
            name: 'Signal Ridge', spot: [10, 8], project: 'hotspring', part: true, thing: 'bathhouse', done: 'bathhouse open', won: 'The bathhouse is open', cheer: 'Warm at last.', hello: 'There is a hot spring here too. Build a bathhouse on it, and keep it supplied.',
            stages: [
              { name: 'Pool', needs: { stone: 36, plank: 24 }, trucks: 1, had: 3, par: 150, unlock: [], lessons: [] },
              { name: 'Keep it warm', needs: { stone: 64, steel: 48 }, steady: 16, trucks: 0, par: 200, unlock: [], lessons: [] }
            ]
          }],
          thing: 'radio mast', done: 'radio mast on air', won: 'The radio mast is on air', cheer: 'Loud and clear.', hello: 'Put a radio mast on the ridge. Nothing grows up here, so timber comes from older land.',
          // The cold river runs on to the edge of the map, so it can’t be driven around.
          recut: { map: [
            '~..t.....^..',
            '~O.......F..',
            '~.....^.....',
            '~.P.........',
            '~......B..t.',
            '~^..........',
            '~...t....R..',
            '~.~~.....^..',
            '~~~~~..P....',
            '~.~~........',
            '~.....F...^.',
            '~..^......t.'
          ] },
          map: [
            '...t.....^..',
            '.O.......F..',
            '......^.....',
            '..P.........',
            '.......B..t.',
            '.^..........',
            '....t....R..',
            '..~~.....^..',
            '.~~~~..P....',
            '..~~........',
            't.....F...^.',
            '...^......t.'
          ],
          stages: [
            { name: 'Anchors', needs: { stone: 44, steel: 20 }, trucks: 2, had: 4, par: 240, unlock: [], lessons: [] },
            { name: 'Mast', needs: { steel: 56, plank: 20 }, trucks: 2, had: 4, par: 300, unlock: [], lessons: [
              { say: 'Nearly all steel. More than one smelter helps, and each needs both ore and timber.', ok: true }
            ] }
          ]
        },
        {
          name: 'Cable Hollow', at: [0, 1], project: 'cableway', lacks: 'RO', rich: 'timber',
          also: [{
            name: 'Cable Hollow', spot: [2, 6], project: 'station', part: true, thing: 'station', done: 'station open', won: 'The station is open', cheer: 'All aboard.', hello: 'Skiers need a way here: build a station, and keep it supplied.',
            stages: [
              { name: 'Platform', needs: { stone: 40, steel: 20 }, trucks: 1, had: 3, par: 150, unlock: [], lessons: [] },
              { name: 'Keep the trains running', needs: { plank: 64, steel: 48 }, steady: 16, trucks: 0, par: 200, unlock: [], lessons: [] }
            ]
          }],
          thing: 'ski lift', done: 'ski lift running', won: 'The ski lift is running', cheer: 'Tips up!', hello: 'Build a ski lift. There is timber, but no rock or ore: bring stone and steel from older land.',
          map: [
            '......t.....',
            '.F......^...',
            '....^.....R.',
            '........P...',
            '.P..........',
            '.....B...t..',
            '...........^',
            '.^...~~.....',
            '....~~~~..O.',
            '.R...~~.....',
            '........F...',
            '..t..^....t.'
          ],
          stages: [
            { name: 'Station', needs: { plank: 44, stone: 44 }, trucks: 2, had: 4, par: 270, unlock: [], lessons: [] },
            { name: 'Cables', needs: { steel: 60, plank: 30, stone: 20 }, trucks: 2, had: 5, par: 420, unlock: [], lessons: [] }
          ]
        }
      ],
      demo: {
        build: [['logging', 3, 0], ['logging', 1, 11], ['sawmill', 3, 2], ['sawmill', 1, 9], ['quarry', 8, 1], ['quarry', 6, 11], ['mine', 11, 5], ['smelter', 8, 5]],
        roads: [[3, 0, 3, 2], [3, 2, 3, 3, 5, 3, 5, 4, 6, 4, 6, 6, 7, 6], [8, 1, 8, 3, 7, 3, 7, 6], [11, 5, 8, 5], [3, 1, 7, 1, 7, 3], [8, 3, 8, 5], [8, 5, 8, 6, 7, 6], [1, 11, 1, 9], [1, 9, 4, 9, 4, 8, 5, 8, 5, 7, 7, 7, 7, 6], [6, 11, 6, 9, 7, 9, 7, 7]],
        trucks: [[3, 0, 3, 2, 2], [1, 11, 1, 9, 2], [3, 2, 7, 6, 3], [1, 9, 7, 6, 4], [8, 1, 7, 6, 4], [6, 11, 7, 6, 3], [11, 5, 8, 5, 3], [3, 0, 8, 5, 4], [8, 5, 7, 6, 4]]
      },
      par: [2350, 3300]
    },
    {
      // A green coast. The lighthouse stands at the end of a headland three tiles wide, so everything squeezes through there.
      id: 'bay', name: 'Lantern Bay', look: 'coast', done: 'all 4 built', won: 'Lantern Bay is open for summer',
      goal: 'Start with a lighthouse on a narrow headland, grow a camp into a city, and build a harbor for the whole coast.',
      grand: { project: 'harbor', a: 'the great harbor', done: 'great harbor open', won: 'The great harbor is open', cheer: 'The first ship is in.', names: ['Basin', 'Docks', 'Crane', 'Warehouse', 'First ship'] },
      overpasses: 4, // For each piece of land.
      tiles: [
        {
          name: 'The Headland', at: [0, 0], project: 'lighthouse',
          thing: 'lighthouse', done: 'lighthouse lit', won: 'The lighthouse is lit', cheer: 'Ships can find their way home.',
          hello: 'Light the headland. It’s a narrow way out there.',
          map: [
            '~~~~~~~~~~~~',
            '~~~~~.B.~~~~',
            '~~~~~...~~~~',
            '~~~......~~~',
            '.S.........~',
            '.....P..t...',
            '..t.....P..R',
            '.^...^......',
            'F..P....^...',
            '......P...t.',
            '.t........F.',
            '..O..t......'
          ],
          stages: [
            { name: 'Rock base', needs: { stone: 24, plank: 10 }, trucks: 8, par: 140, unlock: ['road', 'remove', 'oneway', 'overpass', 'logging', 'sawmill', 'quarry'], lessons: [
              { say: 'The headland is only three tiles wide, and every load has to cross it. Leave room there for more roads.', ok: true }
            ] },
            { name: 'Tower', needs: { stone: 44, plank: 30 }, trucks: 6, par: 190, unlock: [], lessons: [
              { say: '6 more trucks. If the headland jams, give each load its own road out to the lighthouse.', ok: true }
            ] },
            { name: 'Gallery', needs: { steel: 28, plank: 24 }, trucks: 8, par: 200, unlock: ['mine', 'smelter'], lessons: [
              { say: '8 more trucks. The gallery is steel, from ore and timber.', ok: true }
            ] },
            { name: 'Lamp', needs: { glass: 50, steel: 40, stone: 30 }, trucks: 10, par: 470, unlock: ['sandpit', 'glassworks'], lessons: [
              { say: '10 more trucks. The lamp needs glass. Tap the dune to open a sand pit.', built: 'sandpit', at: [1, 4] },
              { say: 'Build a glassworks on a plot. It makes glass from sand and timber.', built: 'glassworks', at: [5, 5] }
            ] }
          ]
        },
        {
          name: 'Harbor Field', at: [0, 1], project: 'market', lacks: 'RS', rich: 'timber',
          anew: {
            project: 'bridge', down: true, thing: 'bridge', done: 'bridge open', won: 'The bridge is open', cheer: 'Mind the ducks.',
            hello: 'A river cuts off the hills, so build a bridge. There is only timber here: stone and steel come from the headland.',
            map: [
              '.....^....~~',
              '.F........~~',
              '.......P..~~',
              '..mt......~~',
              '.mmm.B....~~',
              '~~~~~~~~~~~~',
              '~~~~~~~~~~~~',
              '..P.....t...',
              '......^....F',
              '.t..........',
              '........P...',
              '^......t....'
            ],
            stages: [
              { name: 'Piers', needs: { stone: 40, plank: 34 }, trucks: 4, par: 210, unlock: [], lessons: [
                { say: '4 more trucks, and the ones that built the lighthouse are free again. The headland has work for them.', ok: true },
                { say: 'It’s a long way. Trucks go faster on one-way roads, so try a loop: one road out and another back.', ok: true },
                { say: 'Mud! Trucks crawl through it at half speed. Go around it, or tap a road in the mud to lay gravel.', ok: true }
              ] },
              { name: 'Span', needs: { steel: 30, plank: 30 }, trucks: 4, par: 240, unlock: [], lessons: [] }
            ]
          },
          thing: 'general store', done: 'general store open', won: 'The general store is open', cheer: 'A bit of everything.', hello: 'Build a general store for the bay. There is only timber here, so stone and glass come from the headland.',
          map: [
            '.....^....t.',
            '.F..........',
            '.......P....',
            '...t......R.',
            '............',
            '.^...B...^..',
            '............',
            '..P.....t...',
            '......^....F',
            '.t..........',
            '....S...P...',
            '^......t....'
          ],
          stages: [
            { name: 'Stalls', needs: { plank: 44, stone: 24 }, trucks: 4, par: 210, unlock: [], lessons: [
              { say: '4 more trucks, and the ones that built the lighthouse are free again. The headland has work for them.', ok: true },
              { say: 'It’s a long way. Trucks go faster on one-way roads, so try a loop: one road out and another back.', ok: true }
            ] },
            { name: 'Glass roof', needs: { glass: 30, plank: 24 }, trucks: 4, par: 240, unlock: [], lessons: [] }
          ]
        },
        {
          name: 'Windy Hill', at: [1, 1], project: 'windmill', lacks: 'F', rich: 'stone',
          thing: 'windmill', done: 'windmill turning', won: 'The windmill is turning', cheer: 'Bread for everyone.', hello: 'Catch the wind with a windmill. No trees grow here, so timber comes from older land.',
          // The harbor river runs on to the edge of the map, so it can’t be driven around.
          recut: { map: [
            '..t......^..',
            '......F.....',
            '.P..........',
            '.....^...R..',
            '............',
            '~~~~~~~~~~~~',
            '~~~~~~~~~~~~',
            '....t....P..',
            '.O....B.....',
            '.......^..F.',
            '..P.........',
            '.t....t...^.'
          ] },
          map: [
            '..t......^..',
            '......F.....',
            '.P..........',
            '.....^...R..',
            '............',
            '..^...B...t.',
            '............',
            '....t....P..',
            '.O..........',
            '.......^..F.',
            '..P.........',
            '.t....t...^.'
          ],
          stages: [
            { name: 'Tower', needs: { stone: 50, plank: 30 }, trucks: 4, par: 250, unlock: [], lessons: [] },
            { name: 'Sails', needs: { plank: 44, steel: 26 }, trucks: 4, par: 260, unlock: [], lessons: [] }
          ]
        },
        {
          name: 'The Pier', at: [1, 0], project: 'wheel', lacks: 'O', rich: 'sand',
          thing: 'big wheel', done: 'big wheel spinning', won: 'The big wheel is spinning', cheer: 'What a view.', hello: 'Build a big wheel by the water. There is no rock or ore, so stone and steel come from older land.',
          map: [
            '~~~~~~~~~~~~',
            '~~~~~~~~~~~~',
            '~~~~~~~..~~~',
            '~~~~.....~~~',
            '~~....B...~~',
            '............',
            '.P...^....F.',
            '......t.....',
            '..^......P..',
            '............',
            '.S...^...O..',
            '......t.....'
          ],
          stages: [
            { name: 'Frame', needs: { steel: 44, stone: 34 }, trucks: 4, par: 280, unlock: [], lessons: [] },
            { name: 'Cabins', needs: { glass: 36, steel: 40, plank: 20 }, trucks: 5, par: 340, unlock: [], lessons: [] }
          ]
        }
      ],
      demo: {
        build: [['logging', 0, 8], ['logging', 10, 10], ['sawmill', 3, 8], ['quarry', 11, 6], ['mine', 2, 11], ['smelter', 6, 9], ['sandpit', 1, 4], ['glassworks', 5, 5]],
        roads: [[0, 8, 3, 8], [1, 4, 4, 4, 4, 5, 5, 5], [2, 11, 2, 10, 6, 10, 6, 9], [10, 10, 7, 10, 7, 9, 6, 9], [0, 8, 0, 5, 4, 5], [11, 6, 11, 5, 9, 5, 9, 4, 8, 4, 8, 3, 7, 3, 7, 1, 6, 1], [6, 9, 6, 1], [3, 8, 3, 3, 5, 3, 5, 1, 6, 1], [5, 5, 5, 3]],
        trucks: [[0, 8, 3, 8, 3], [3, 8, 6, 1, 5], [11, 6, 6, 1, 6], [2, 11, 6, 9, 3], [10, 10, 6, 9, 3], [6, 9, 6, 1, 5], [1, 4, 5, 5, 2], [0, 8, 5, 5, 3], [5, 5, 6, 1, 2]]
      },
      par: [2400, 3400]
    }
  ];

  // One map for the whole region, one list of stages, and which tile of land each belongs to.
  REGIONS.forEach(function (r) {
    var w = r.tiles[0].map[0].length, h = r.tiles[0].map.length, rows = [], x, y;
    for (y = 0; y < h * 2; y++) { rows.push(''); for (x = 0; x < 2; x++) rows[y] += r.tiles.filter(function (t) { return t.at[0] === x && t.at[1] === (y / h | 0); })[0].map[y % h]; }
    r.map = rows; r.tileW = w; r.tileH = h; r.stages = [];
    var ox = r.tiles[0].at[0] * w, oy = r.tiles[0].at[1] * h;
    r.tiles.forEach(function (t, i) {
      t.par = 0;
      t.stages.forEach(function (g) { g.tile = i; t.par += g.par; r.stages.push(g); });
    });
    r.tiles[0].stages.forEach(function (g) { g.lessons.forEach(function (l) { if (l.at) l.at = [l.at[0] + ox, l.at[1] + oy]; }); });
    r.demo.build.forEach(function (b) { b[1] += ox; b[2] += oy; });
    r.demo.roads.forEach(function (line) { for (var i = 0; i < line.length; i += 2) { line[i] += ox; line[i + 1] += oy; } });
    r.demo.trucks.forEach(function (t) { t[0] += ox; t[1] += oy; t[2] += ox; t[3] += oy; });
  });

  // What a finished project does for the land it stands on. speed: trucks. work: buildings. cross: junctions.
  // The others take an order: enough of the first good on their list that can be made, for more trucks.
  var PERKS = {
    station: { work: 1.25 }, cableway: { speed: 1.2 }, windmill: { work: 1.25 }, watertower: { work: 1.25 }, clocktower: { work: 1.25 },
    observatory: { cross: 1.45 }, lighthouse: { cross: 1.45 }, mast: { cross: 1.45 },
    market: { order: ['bread', 'plank'] }, museum: { order: ['brick', 'stone'] }, yeti: { order: ['stone'] }, boat: { order: ['plank'] }, aquarium: { order: ['glass', 'plank'] }, balloon: { speed: 1.2 }, icerink: { work: 1.25 }, hotspring: { work: 1.25 }, bandstand: { cross: 1.45 }, lodge: { order: ['plank'] }, townhall: { order: ['brick', 'stone'] }, greenhouse: { order: ['glass', 'plank'] }, monument: { order: ['stone'] }, wheel: { order: ['steel'] }
  };

  // What a map is called as it grows, by how many projects are done. Each new name brings trucks.
  var RANKS = [[0, 'Camp'], [2, 'Outpost'], [5, 'Village'], [9, 'Town'], [13, 'City']], GRAND = 16; // The grand project opens after this many.

  root.SUPPLY_DATA = { PERKS: PERKS, RANKS: RANKS, GRAND: GRAND, GOODS: GOODS, BUILDINGS: BUILDINGS, SPOTS: SPOTS, REGIONS: REGIONS };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_DATA;
})(typeof window === 'undefined' ? globalThis : window);
