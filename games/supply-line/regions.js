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
        { name: 'Footings', needs: { plank: 10 }, trucks: 5, unlock: ['road', 'remove', 'logging', 'sawmill'] },
        { name: 'Piers', needs: { plank: 14, stone: 14 }, trucks: 4, unlock: ['quarry'] },
        { name: 'Deck', needs: { plank: 34, stone: 26 }, trucks: 5, unlock: ['oneway'] },
        { name: 'Towers', needs: { steel: 24, stone: 24 }, trucks: 7, unlock: ['mine', 'smelter', 'overpass'] },
        { name: 'Cables', needs: { steel: 60, plank: 50, stone: 40 }, trucks: 9, unlock: [] }
      ],
      par: [900, 1200, 1600] // Seconds for three, two and one flags.
    }
  ];

  root.SUPPLY_DATA = { GOODS: GOODS, BUILDINGS: BUILDINGS, SPOTS: SPOTS, REGIONS: REGIONS };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_DATA;
})(typeof window === 'undefined' ? globalThis : window);
