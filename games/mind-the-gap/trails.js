// The trails, in cells of 40 units, 48 wide and 27 tall. `ground` blocks are x, top, width, and run down to the bottom.
// `slabs` hang in the air: x, y, width. `slopes` are x, y, width, height: a wedge that climbs to the right, or to the left if the width is negative.
// `water` is how low a truck can fall, `grip` how well tires hold (1 if left out), and `landmark` something to look at and where.
// Keep every trail possible to finish with nothing built on it: run tests/check.js after a change.
window.BAD_ROAD_TRAILS = [
  { name: 'Broken Bridge', theme: 'alpine', start: [2.6, 17], finish: 44, water: 25.2,
    ground: [[-30, 17, 41], [17, 19, 6], [27, 16, 4], [37, 14, 45]],
    slopes: [], slabs: [[20, 11, 6]], wreck: [[11, 17], [37, 14]] },
  // Down one side of a canyon and up the other.
  { name: 'Red Canyon', theme: 'redrock', start: [2.6, 12], finish: 44, water: 25.6, landmark: ['arch', 1010],
    ground: [[-30, 12, 40], [14, 16, 5], [22, 20, 8], [33, 17, 4], [40, 14, 45]],
    slopes: [], slabs: [[23, 12, 6]] },
  // Ice floes. Everything is slippery.
  { name: 'Snowfields', theme: 'snow', start: [2.6, 16], finish: 44, water: 23.6, grip: 0.42,
    ground: [[-30, 16, 40], [14, 19, 8], [26, 19, 7], [36, 16, 45]],
    slopes: [], slabs: [[17, 12, 7]] },
  // A climb in the dark.
  { name: 'Night Run', theme: 'night', start: [2.6, 21], finish: 44, water: 25.6,
    ground: [[-30, 21, 39], [12, 19, 6], [21, 17, 5], [30, 14, 5], [38, 11, 45]],
    slopes: [], slabs: [[13, 13, 5], [22, 10, 5]] },
  // Humps to launch off.
  { name: 'Imperial Sand Dunes', theme: 'dunes', start: [2.6, 19], finish: 44, water: 25.6,
    ground: [[-30, 19, 41], [17, 20, 13], [35, 18, 6], [41, 15, 45]],
    slopes: [[7, 17, 4, 2], [18, 17, 5, 3], [28, 17, -5, 3], [36, 15, 5, 3]], slabs: [] },
  // Stepping stones over a high river.
  { name: 'River Valley', theme: 'forest', start: [2.6, 17], finish: 44, water: 22.4, landmark: ['falls', 900],
    ground: [[-30, 17, 40], [14, 19, 3], [21, 17, 4], [29, 19, 3], [35, 17, 3], [41, 15, 45]],
    slopes: [], slabs: [[15, 11, 4], [26, 12, 4]] }
];
// Colors, from the main game's levels. far, mid and near are the hills; edge, road, low and deep are the bands of the ground.
// `pit` is what's at the bottom: [color, its top edge, glints], and `splash` the two colors a truck throws up falling in.
window.BAD_ROAD_THEMES = {
  alpine: { ridge: 'peak', scenery: 'pine', sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', edge: '#A9672F', road: '#E0A23A', low: '#C98529', deep: '#A9672F', rut: '#EDBE68', rock: ['#3C5361', '#8FA3AB'], pit: ['#4F8597', '#6FA0B0', '#CFE0DF'], splash: ['#CFE0DF', '#6FA0B0'] },
  redrock: { ridge: 'mesa', scenery: 'cactus', sun: '#FBF6EA', sky: '#F4D29C', far: '#DC9C6B', mid: '#B8623A', near: '#7E3B27', edge: '#7E3B27', road: '#E8B874', low: '#C9774B', deep: '#A4532F', rut: '#F4D29C', rock: ['#7E3B27', '#C9774B'], pit: ['#5A2A1D', '#7E3B27'], splash: ['#F4D29C', '#C9774B'] },
  snow: { ridge: 'peak', scenery: 'pine', snow: true, rim: '#7390A0', sky: '#CFDDE3', far: '#B3C5CE', mid: '#7390A0', near: '#3C5361', edge: '#A9BFCA', road: '#F4F1E8', low: '#D5E0E4', deep: '#A9BFCA', rut: '#C6D5DC', rock: ['#3C5361', '#FBF6EA'], pit: ['#4F7F93', '#8DB3C0', '#CFE0DF'], splash: ['#FBF6EA', '#8DB3C0'] },
  night: { ridge: 'peak', scenery: 'pine', night: true, sun: '#F3E6CB', sky: '#16232D', far: '#34495A', mid: '#22333F', near: '#111B22', edge: '#5E3D24', road: '#9A6E38', low: '#6B4A25', deep: '#4A3119', rut: '#B38548', rock: ['#3C5361', '#8FA3AB'], pit: ['#0B1217', '#1A2A35'], splash: ['#8FA3AB', '#C9A26B'] },
  dunes: { ridge: 'hill', scenery: 'grass', sun: '#FBF6EA', sky: '#CFE0E2', far: '#7FA9B8', mid: '#E3C585', near: '#CFA45C', edge: '#CFA45C', road: '#EBD09A', low: '#D9B877', deep: '#C99C52', rut: '#F6E5BD', rock: ['#8A5C3C', '#C99C52'], pit: ['#A87C3C', '#C99C52'], splash: ['#F6E5BD', '#CFA45C'] },
  forest: { ridge: 'hill', scenery: 'oak', sky: '#ECE8CF', far: '#B9BE90', mid: '#7F9058', near: '#46583A', edge: '#5F7A3C', road: '#B98A5A', low: '#8F6C45', deep: '#6E5236', rut: '#CDA377', rock: ['#5B5F55', '#A9AD9B'], pit: ['#4F8597', '#6FA0B0', '#CFE0DF'], splash: ['#CFE0DF', '#6FA0B0'] }
};
// Each stage's own pieces: what they're called, how they look (`look` is a picture in draw.js), how often they turn up (`odds`)
// and what they do. Anything left out is as it is in pieces.js. `hit` finishes the line on the scores for whoever it wrecks.
// Animals: `kick` is how hard they throw a truck (along, up), and `bites` ones wreck it.
// Things that fly across: `hop` bounce, `wave` flutter, `grow` get bigger, `flings` throw a truck instead of wrecking it.
// Things that drop: `accel`, `period` and `wait` set the pace, and `dumps` ones knock a truck down instead of wrecking it.
// Mud: `top` and `jump` are shares of the usual speed and jump, and it swallows a truck after `sinks` seconds.
// `tangles` slows a truck to a crawl instead of wrecking it, and `slick` is a share of the usual grip.
window.BAD_ROAD_KITS = {
  alpine: {
    cactus: { name: 'Broken post', about: 'Splintered. Don’t touch it', look: 'post', hit: 'hit a broken post' },
    weed: { name: 'Runaway tires', about: 'Bounce across. Go under or over', look: 'tire', hit: 'hit by a tire', hop: 75 },
    slide: { odds: 4 }
  },
  redrock: {
    log: { name: 'Juniper log' }, cactus: { odds: 4 }, weed: { odds: 4 },
    mud: { name: 'Quicksand', about: 'Swallows you if you hang about', look: ['#A4532F', '#D99A66'], hit: 'sank in quicksand', jump: 0.6, sinks: 1.5 },
    elk: { name: 'Bighorn sheep', about: 'Butts you a long way', look: 'sheep', speed: 80, kick: [900, 330] }
  },
  snow: {
    log: { name: 'Snowy log', look: '#FBF6EA' }, ramp: { name: 'Snow ramp' }, boulder: { name: 'Ice block', about: 'A step up, but it’s slippery', look: 'ice', odds: 3, slick: 0.25 },
    cactus: { name: 'Ice spikes', look: 'ice', hit: 'hit the ice spikes' },
    weed: { name: 'Snowballs', about: 'Get bigger as they roll', look: 'snowball', hit: 'hit by a snowball', odds: 4, r: 12, grow: 22 },
    slide: { name: 'Icicles', about: 'Drop fast', look: 'icicle', hit: 'hit by an icicle', accel: 2200, r: 17, period: 2.4 },
    mud: { name: 'Deep snow', about: 'Very slow going', look: ['#9FB8C4', '#C9DAE1'], top: 0.28 },
    elk: { name: 'Polar bear', about: 'Wrecks you. Keep away', look: 'polar', hit: 'caught by a polar bear', speed: 50, bites: true }
  },
  night: {
    cactus: { name: 'Barbed wire', look: 'wire', hit: 'hit barbed wire' },
    weed: { name: 'Bats', about: 'Flutter up and down', look: 'bat', hit: 'hit by a bat', odds: 4, wave: 45 },
    elk: { about: 'Look for the eyes. It kicks', look: 'eyes' }, spring: { odds: 3 }
  },
  dunes: {
    log: { name: 'Driftwood', look: 'drift' }, ramp: { name: 'Sand ramp', odds: 3 }, boulder: { name: 'Sandstone' }, spring: { odds: 3 },
    cactus: { name: 'Prickly pear', look: 'pear', hit: 'hit a prickly pear' },
    weed: { name: 'Dust devils', about: 'Fling you into the air', look: 'devil', hit: 'hit by a dust devil', speed: 210, r: 19, flings: true },
    slide: { name: 'Sandfall', about: 'Knocks you down', look: 'sand', hit: 'hit by falling sand', r: 24, period: 2.2, wait: 0.7, dumps: true },
    mud: { name: 'Soft sand', about: 'Bogs you down', look: ['#B98A4C', '#D3AC68'], odds: 3, top: 0.32 },
    elk: { name: 'Camel', about: 'Throws you high', look: 'camel', speed: 45, kick: [260, 850] }
  },
  forest: {
    log: { name: 'Mossy log', look: '#6F8043', odds: 4 }, boulder: { name: 'Mossy boulder', look: 'moss' }, lift: { odds: 3 },
    cactus: { name: 'Brambles', about: 'Tangle you up', look: 'bramble', hit: 'hit the brambles', tangles: true },
    weed: { name: 'Rolling logs', about: 'Big and fast', look: 'roller', hit: 'hit by a rolling log', speed: 430, r: 19 },
    slide: { name: 'Acorns', about: 'Drop one after another', look: 'acorn', hit: 'hit by an acorn', accel: 1500, r: 15, period: 1.7, wait: 0.5 },
    mud: { name: 'Bog', about: 'You can’t jump out of it', look: ['#46532C', '#6F8043'], odds: 3, jump: 0 },
    elk: { name: 'Black bear', about: 'Wrecks you. Keep away', look: 'bear', hit: 'caught by a black bear', speed: 75, bites: true }
  }
};
