// Scares every elk on every stage, both ways, and follows it: it must leave the road on solid ground, never over a drop, and stand still in the end.
// node games/no-way-back/tests/elk.js [days of Today's race to try, 10 if left out]
global.window = global; const A = '../../../assets/3d/';
[A + 'road', A + 'drive', '../sim', '../stages', '../campaign', '../daily', A + 'models', '../look/models', '../look/gl', '../look/land', '../look/elk'].forEach(f => require(f + '.js'));
const stages = HOT_STAGES.concat(Object.values(HOT_CAMPAIGN).concat([HOT_CAMPAIGN]).filter(Array.isArray).flat().filter(s => s && s.road)), days = process.argv[2] ? +process.argv[2] : 10; let tried = 0, bad = 0;
for (let d = 0; d < days; d++) stages.push(...HOT_DAILY.circuit(new Date(Date.UTC(2026, 11, 27 + d)).toISOString().slice(0, 10)).stages);
stages.filter(st => st.things.some(t => t[1] === 'elk')).forEach(st => {
  const road = CONVOY_ROAD.build(st), land = HOT_LAND.build(st, road, HOT_MODELS), herd = HOT_ELK.herd(road, land, HOT_MODELS);
  st.things.filter(t => t[1] === 'elk').forEach(t => [-1, 1].forEach(way => {
    const s = road.start + t[0], wrong = m => { bad++; console.log('FAIL ' + st.id + ' at ' + t[0] + ', facing ' + (way < 0 ? 'left' : 'right') + ': ' + m); }; let gap = 0, step = 0, last = null, w; herd.clear(); tried++;
    for (let f = 0; f < 60 * 15; f++) {
      herd.tick(1, { s, x: 0, way, run: f > 0, eye: null }, 1 / 60); w = herd.where(1); if (last) step = Math.max(step, Math.abs(w.y - last.y)); last = w;
      if (w.off) { const g = land.floor(w.x, w.z); gap = Math.max(gap, g ? Math.abs(w.y - g.h) : 99); } else if (Math.abs(w.side) > road.get('w', w.s) && [2, Math.sign(w.side)].includes(road.edge(w.s))) return wrong('went over the drop');
    }
    if (!w.off) wrong('never left the road'); if (!w.still) wrong('never stopped'); if (gap > 0.6) wrong(gap.toFixed(2) + ' m off the ground'); if (step > 0.2) wrong('jumped ' + step.toFixed(2) + ' m in a frame');
  }));
});
console.log(bad ? bad + ' failed' : tried + ' scared elk all found solid ground'); process.exit(bad ? 1 : 0);
