// Makes the front page's picture from the game's own drawing, without the dials: node games/no-way-back/tests/picture.js [stage, seconds, truck] (needs Playwright)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), [stage = 1, sec = 24, truck = 0] = process.argv.slice(2).map(Number);
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 2 }); await p.setContent('<body></body>');
  // Only the drawing. The game's own page would have a second renderer, and two can't share the trucks.
  for (const f of ['../../assets/3d/road', '../../assets/3d/drive', 'sim', 'stages', '../../assets/3d/models', '../../assets/3d/gl', '../../assets/3d/land', '../../assets/3d/elk', 'draw']) await p.addScriptTag({ path: path.join(__dirname, '..', f + '.js') });
  const url = await p.evaluate(([stage, sec, truck]) => {
    const how = { pace: 1, bend: 0.6, alone: true }, st = HOT_STAGES[stage], road = CONVOY_ROAD.build(st), s = new HOT_SIM.Sim(st, { road, kinds: [truck, 0, 1, 2, 3, 4].filter((k, i, a) => a.indexOf(k) === i) }), big = document.createElement('canvas'), D = HOT_DRAW.create(big, { keep: true });
    D.stage(st, road); D.size(640, 480, 2); while (s.time < sec) { s.trucks[0].input = s.mate(s.trucks[0], how); s.step(); D.tick(s, 1 / 60); s.events.length = 0; }
    D.draw(s, [{ player: 0, truck: 0, x: 0, y: 0, w: 640, h: 480 }], { calm: true, time: s.time, dt: 0 });
    const c = document.createElement('canvas'); c.width = 640; c.height = 480; c.getContext('2d').drawImage(big, 0, 0, 640, 480); return c.toDataURL('image/png');
  }, [stage, sec, truck]);
  fs.writeFileSync(process.env.OUT || path.join(__dirname, '../picture.png'), Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();
