// Every game on the front page, in order. Space opens the first one.
// To add a game, put it in games/<folder>/ with an index.html and a 4:3 picture.png, then list it here.
window.CONVOY_GAMES = [
  {
    folder: 'convoy',
    name: 'Convoy',
    about: 'Lead three trucks over 50 levels, from the highway to the hardest trails.',
    best: ['convoy-high-score'] // Where the game saves its high scores. The card shows the highest. Optional.
  },
  {
    folder: 'hold-the-pass',
    name: 'Hold the Pass',
    about: 'You are the mountain. Stop the trucks before they plant ten flags on your summit.',
    best: ['hold-the-pass-best-ophir', 'hold-the-pass-best-mesa', 'hold-the-pass-best-winter']
  },
  {
    folder: 'mind-the-gap',
    name: 'Mind the Gap',
    about: 'Everyone adds a piece to the trail. Then everyone has to drive it. For 1 to 4 people, on one device or online.',
    picture: 'cover.png' // Only needed if it isn't picture.png.
  },
  {
    folder: 'switchback',
    name: 'Switchback',
    about: 'Every truck behind drives your exact line. Cut a corner too tight and you lose the last one.'
  }
];
