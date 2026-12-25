// Makes the front page's picture from the game's own drawing: node games/camp-kitchen/tests/picture.js (needs Playwright)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1000, height: 750 } }); await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.evaluate(() => document.fonts.ready);
  const url = await p.evaluate(() => {
    const s = new KITCHEN_SIM.Sim(3, { map: 'wide', cooks: 1 }); s.convoy = 7; s.time = 100; s.fire = 78; s.plates = 4;
    const truck = (kind, foods, share) => ({ kind, convoy: 7, state: 'waiting', t: 5, wait: 40, patience: 40 * share, warned: true, orders: foods.map(f => ({ food: f, done: '' })) });
    s.slots[0].truck = truck(2, ['corn'], 0.55); s.slots[1].truck = truck(1, ['beans', 'trout'], 0.8); s.slots[2].truck = truck(0, ['sausage'], 0.2);
    s.grill = [{ food: 'corn', done: 1.1 }, { food: 'beans', done: 0.7 }, { food: 'trout', done: 1.05 }, null].map(g => g && Object.assign(g, { was: s.stage(g) }));
    Object.assign(s.cooks[0], { x: 11.1, y: 3.75, face: 1, hand: { kind: 'food', food: 'sausage', prepped: true, done: 1.1, plated: true, stage: 'ready' } }); s.raccoons = [{ id: 1, state: 'creeping', t: 1, side: -1, x: 5.3, y: 6.4, food: null }];
    const big = KITCHEN_DRAW.photo(s, { time: 2.3, calm: true, mine: [], names: {}, pops: [], puffs: [], hints: [], tarp: 0, shake: 0, playing: false }, 1000, 750), c = document.createElement('canvas'); c.width = 640; c.height = 480; c.getContext('2d').drawImage(big, 170, 212, 660, 495, 0, 0, 640, 480); return c.toDataURL('image/png');
  });
  fs.writeFileSync(path.join(__dirname, '../picture.png'), Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();
