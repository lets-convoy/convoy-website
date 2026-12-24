// The drive out: an easy highway, then a narrow mountain road.
window.CONVOY_LEVELS.push(
  { name: 'The Highway', theme: 'highway', kinds: ['car', 'car', 'cone'], max: 1,
    tip: '<kbd>W</kbd> <kbd>S</kbd> steer, <kbd>A</kbd> brake, <kbd>D</kbd> gas<br><kbd>Space</kbd> jump, <kbd>Shift</kbd> boost, <kbd>H</kbd> honk, <kbd>M</kbd> sound on or off', touch: 'Drag anywhere to steer<br>Tap left to honk at slow cars, tap right to jump', pad: 'Left stick steers and sets your speed<br><kbd data-pad="0"></kbd> jump, <kbd data-pad="2"></kbd> or <kbd data-pad="7"></kbd> boost, <kbd data-pad="1"></kbd> honk' },
  { name: 'Mountain Road', theme: 'alpine', lanes: 3, cliff: true, kinds: ['rock', 'oncoming', 'rock'], max: 1, wides: 0.06, wide: ['gap'], landmark: 'bridge',
    road: '#B9A58A', rut: '#D2C2A9', edge: '#8C7356', tip: 'Three lanes and a long drop. Watch for oncoming cars' },
  // The original first level
  { name: 'Mountain Pass', theme: 'alpine', kinds: ['rock', 'log', 'tree'], wides: 0.1, wide: ['gap'], landmark: 'cabin',
    tip: 'The dirt starts here. Jump logs and rocks, steer around trees' }
);
