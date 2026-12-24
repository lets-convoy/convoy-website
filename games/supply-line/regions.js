// What Supply Line is made of: goods, buildings and regions, all as data. The rules that use them are in sim.js.
(function (root) {
  'use strict';

  // color is the load on a truck. The icons are in draw.js, under the same names.
  var GOODS = {
    timber: { name: 'Timber', color: '#7E4A26' },
    plank: { name: 'Planks', color: '#E0A23A' },
    stone: { name: 'Stone', color: '#C3D0D6' },
    ore: { name: 'Ore', color: '#A3352A' },
    steel: { name: 'Steel', color: '#6F8894' }
  };

  // makes: what comes out. from: what one of them uses up. every: seconds to make one. room: how many of each good fit.
  // on: the kind of spot it can be built on.
  var BUILDINGS = {
    logging: { name: 'Timber camp', on: 'forest', makes: 'timber', every: 1.9, room: 8 },
    quarry: { name: 'Quarry', on: 'rock', makes: 'stone', every: 1.9, room: 8 },
    mine: { name: 'Ore mine', on: 'seam', makes: 'ore', every: 1.9, room: 8 },
    sawmill: { name: 'Sawmill', on: 'pad', makes: 'plank', from: { timber: 1 }, every: 1.7, room: 8 },
    smelter: { name: 'Smelter', on: 'pad', makes: 'steel', from: { ore: 1, timber: 1 }, every: 2.1, room: 8 },
    site: { name: 'Bridge', on: 'site', site: true }
  };
  var SPOTS = {
    forest: { name: 'Forest' }, rock: { name: 'Rock face' }, seam: { name: 'Ore seam' }, pad: { name: 'Building plot' }, site: { name: 'Bridge' }
  };

  // The map, back row first. . open ground  ^ peak  t pines  ~ river  - far bank  F forest  R rock face  O ore seam  P plot  B bridge
  // Roads can cross open ground, and run up to any spot.
  // A stage is what the bridge needs next. trucks join when it starts, and unlock lists the tools and buildings it brings.
  // par is a good time for the stage in seconds. Lessons come one at a time, each until it is done: built, road or trucks
  // name the kinds of building it is about, and ok just needs reading.
  var REGIONS = [
    {
      id: 'gorge', name: 'Ochre Gorge', look: 'ophir', project: 'bridge',
      map: [
        '-----------',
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
      overpasses: 3,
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
      ],
      // The busy network behind the start screen.
      demo: {
        build: [['logging', 1, 10], ['sawmill', 3, 7], ['quarry', 9, 10], ['mine', 0, 6], ['logging', 10, 6], ['smelter', 7, 7]],
        roads: [[1, 10, 2, 10, 2, 7, 3, 7], [3, 7, 3, 6, 1, 6, 1, 3, 5, 3], [9, 10, 9, 9, 8, 9, 8, 6, 9, 6, 9, 3, 5, 3], [10, 6, 10, 7, 7, 7], [0, 6, 1, 6], [3, 6, 4, 6, 4, 7, 7, 7], [7, 7, 7, 6, 6, 6, 6, 4, 5, 4, 5, 3]],
        trucks: [[1, 10, 3, 7, 4], [3, 7, 5, 3, 6], [9, 10, 5, 3, 7], [0, 6, 7, 7, 5], [10, 6, 7, 7, 3], [7, 7, 5, 3, 5]]
      },
      par: [900, 1260] // Seconds for three flags and for two.
    }
  ];

  root.SUPPLY_DATA = { GOODS: GOODS, BUILDINGS: BUILDINGS, SPOTS: SPOTS, REGIONS: REGIONS };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_DATA;
})(typeof window === 'undefined' ? globalThis : window);
