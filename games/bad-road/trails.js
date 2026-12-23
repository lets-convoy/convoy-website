// The trails, in cells of 40 units, 48 wide and 27 tall. `ground` blocks are x, top, width, and run down to the bottom.
// `slabs` hang in the air: x, y, width. `slopes` are x, y, width, height: a wedge that climbs to the right, or to the left if the width is negative.
// Keep every trail possible to finish with nothing built on it: run tests/check.js after a change.
window.BAD_ROAD_TRAILS = [
  { name: 'Broken Bridge', theme: 'alpine', start: [2.6, 17], finish: 44, water: 25.2,
    ground: [[-30, 17, 41], [17, 19, 6], [27, 16, 4], [37, 14, 45]],
    slopes: [], slabs: [[20, 11, 6]], wreck: [[11, 17], [37, 14]] }
];
// Colors, the same as the main game's alpine levels.
window.BAD_ROAD_THEMES = {
  alpine: { sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', edge: '#A9672F', road: '#E0A23A', low: '#C98529', deep: '#A9672F', rut: '#EDBE68', dust: '#F3E6CB', rock: ['#3C5361', '#8FA3AB'] }
};
