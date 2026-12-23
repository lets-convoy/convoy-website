// Kansas, Missouri, Arkansas, Tennessee, Pennsylvania and Michigan
window.CONVOY_LEVELS.push(
  { name: 'Rattlesnake Alley', place: 'Kansas Rocks, Kansas', trail: true, theme: 'prairie', kinds: ['rock', 'log', 'weed'], tail: true, mud: 0.2, wides: 0.1, wide: ['gap', 'ledge'], herds: 0.16, animal: 'cow', landmark: 'windmill',
    tip: 'Look after all three trucks. Tumbleweeds can catch the ones behind you' },
  { name: 'C2', place: 'Kansas Rocks, Kansas', trail: true, theme: 'prairie', scenery: 'oak', leaf: '#7C7A35', kinds: ['boulder', 'rock', 'tree'], tail: true, climbs: 0.06, ramps: 0.12, wides: 0.24, wide: ['ledge'],
    sky: '#E9DDB8', road: '#C7B189', rut: '#DAC9A6', tip: 'Limestone ledges, one after another' },
  // The original third level
  { name: 'River Valley', theme: 'forest', scenery: 'tree', leaf: '#2F5446', kinds: ['log', 'tree', 'rock'], tail: true, slides: 0.06, wides: 0.18, wide: ['water', 'deep'], herds: 0.16, landmark: 'cabin',
    sky: '#E3E8D3', far: '#A9BFA8', mid: '#6B8F78', near: '#2F5446', edge: '#5B7A3A', road: '#CFA062', low: '#7D9148', rut: '#E0BC85', dust: '#EBDDBB',
    tip: 'Elk crossing. <b>Honk</b> to clear them, and jump the streams' },
  { name: 'Cougar Crossing', place: 'Southern Missouri Off-Road Ranch', trail: true, theme: 'forest', kinds: ['tree', 'rock', 'log', 'boulder'], tail: true, gardens: 0.06, mud: 0.3, wides: 0.16, wide: ['ford', 'ledge'],
    leaf: '#C9702F', sky: '#F3E6CB', far: '#DDB06C', mid: '#C07A35', near: '#7A4423', edge: '#6B4326', low: '#A9672F', tip: 'Fall in the Ozarks. Mud slows you, so jump it' },
  { name: 'Quartz Canyon', place: 'Hot Springs, Arkansas', trail: true, theme: 'forest', kinds: ['boulder', 'rock', 'tree'], tail: true, gardens: 0.08, slides: 0.06, ramps: 0.15, mud: 0.15, wides: 0.2, wide: ['ledge', 'gap'],
    rock: ['#9C93A0', '#FBF6EA'], slab: ['#F1ECEA', '#9C93A0'], road: '#C08E6A', rut: '#D6AC8D', tip: 'White quartz everywhere, and all of it is hard' },
  { name: 'Windrock Trail 16', place: 'Oak Ridge, Tennessee', trail: true, theme: 'forest', cliff: true, lanes: 3, kinds: ['log', 'tree', 'boulder'], tail: true, slides: 0.12, dropoffs: 0.08, mud: 0.35, wides: 0.16, wide: ['gap', 'water'],
    sky: '#D8E0DC', far: '#A3B7B4', mid: '#66857D', near: '#35524A', leaf: '#4F7350', edge: '#4A3A2A', road: '#A47A52', rut: '#BC9670', tip: 'Smoky ridgelines, slick mud and a steep drop' },
  { name: 'Crawler Ridge', place: 'Tremont, Pennsylvania', trail: true, theme: 'forest', kinds: ['boulder', 'boulder', 'rock', 'log'], tail: true, max: 3, gardens: 0.1, climbs: 0.06, ramps: 0.15, wides: 0.24, wide: ['ledge'],
    leaf: '#4C6B45', rock: ['#3F474B', '#8E979A'], slab: ['#8E979A', '#3F474B'], sky: '#DCDFD6', far: '#AEB5A6', mid: '#75806C', near: '#3A4438', road: '#9A8468', rut: '#B39E82', low: '#6E5F4C', tip: 'Coal country boulders. Pick a line and commit' },
  { name: 'Marble Head Loop', place: 'Drummond Island, Michigan', trail: true, theme: 'forest', scenery: 'tree', leaf: '#35594A', kinds: ['tree', 'rock', 'boulder'], tail: true, gardens: 0.06, mud: 0.3, wides: 0.22, wide: ['ledge', 'deep'], landmark: 'lake',
    rock: ['#8B9296', '#F4F1E8'], slab: ['#F4F1E8', '#A3A9A8'], sky: '#DCE9EC', far: '#8FB7C4', mid: '#5E8A8A', near: '#2F5446', road: '#D8CDB6', rut: '#EAE2D0', low: '#A8A78C', edge: '#6F7B5E', tip: 'Pale limestone steps beside the big lake' },
  // The original fourth level
  { name: 'Snowfields', theme: 'snow', grip: 4, kinds: ['rock', 'tree', 'log'], tail: true, wides: 0.16, wide: ['gap'], herds: 0.06,
    tip: 'Icy road. The trucks slide, so turn early' }
);
