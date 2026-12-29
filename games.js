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
    online: 4, // How many can play online. A group on the front page can only open games that have this.
    name: 'Mind the Gap',
    about: 'Everyone adds a piece to the trail. Then everyone has to drive it. For 1 to 4 people, on one device or online.',
    picture: 'cover.png' // Only needed if it isn't picture.png.
  },
  {
    folder: 'switchback',
    name: 'Switchback',
    about: 'Every truck behind drives your exact line. Cut a corner too tight and you lose the last one.'
  },
  {
    folder: 'last-light',
    online: 4,
    name: 'Last Light',
    about: 'Eight trucks are stranded in the dark. Find them and tow them home before your fuel runs out. For 1 to 4 people, on one device or online.',
    best: ['last-light-best']
  },
  {
    folder: 'trail-boss',
    name: 'Trail Boss',
    about: 'Three trucks, one camp. Push, jump and tow your way there in 27 puzzles.'
  },
  {
    folder: 'winch-out',
    online: 3,
    name: 'Winch Out',
    about: 'Get three trucks over ledges, mud and boulders with gas, brakes and a winch. For 1 to 3 people, on one screen or online.',
    best: ['winch-out-best']
  },
  {
    folder: 'supply-line',
    name: 'Supply Line',
    about: 'Draw the roads, send the trucks and build a bridge. Then untangle the traffic, on three maps that keep growing.'
  },
  {
    folder: 'trail-crew',
    online: 4,
    name: 'Trail Crew',
    about: 'Clear an old trail network, haul home the wood and rock, and build up your truck and camp. For 1 to 4 people.'
  },
  {
    folder: 'powder-day',
    online: 5,
    name: 'Powder Day',
    about: 'Build a ski run, then race everyone down each other’s. For 1 to 5 people, on one device or online, with computer skiers.',
    best: ['powder-day-best-run']
  },
  {
    folder: 'camp-kitchen',
    online: 4,
    name: 'Camp Kitchen',
    about: 'Hungry trucks, one campfire, and jeeps that won’t wait. Run, cook, carry and wash up. For 1 to 4 people online, or two on one keyboard.',
    best: ['camp-kitchen-best-1', 'camp-kitchen-best-2', 'camp-kitchen-best-3', 'camp-kitchen-best-4']
  },
  {
    folder: 'trail-badges',
    online: 4,
    name: 'Trail Badges',
    about: 'A deck building game. Put three trucks to work, buy better cards, and carry home the most badges of honor. For 1 to 4 people, on one device or online.',
    best: ['trail-badges-best']
  },
  {
    folder: 'no-way-back',
    online: 5,
    name: 'No Way Back',
    about: 'A 3D rally from the driver’s seat. Sixteen circuits over passes, rivers, ice and lava, four of them real trails, on a road that’s falling apart behind you. Pick a truck, take on a 20-stage campaign, and don’t get caught. For 1 to 5 people online, or two on one keyboard.'
  },
  {
    folder: 'rockfall',
    online: 4,
    name: 'Rockfall',
    about: 'One boulder, fifteen packs of mountains and a new one every day. Steer it down and watch the avalanche catch the side by sides tearing up the mountain. For 1 to 4 people, taking turns or online.',
    best: 'ophirpass engineerpass imogenepass blackbearpass poughkeepsiegulch'.split(' ')
      .concat('cottonwoodcreek grandpas wetsockfork nosebleednotch surveyorsregret hotbrake soggycrossing quickbottomwash blackcanyonrim pancakeridges potatosaladhill scorpionsporch mustache2 mirrorlake2 coldcoffee2 cinder2 devils2 crater2 glamis2 gullet2 grumbler2 lantern2 elephant2 longcanyon2 fins2 spider2 slate2 redcone2 hagerman2 medano2 rubicon2 dusy2 sundaydrive leftfork shortcut canary argument mydust secondgear dontstop breakup headsup loosechange gravity heavylid shovel seeyou'.split(' ')).map(function (m) { return 'rockfall-best2-' + m; })
  }
];
