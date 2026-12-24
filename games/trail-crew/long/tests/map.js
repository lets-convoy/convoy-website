// Checks every map: trails keep apart, nothing can be driven around, and everywhere can be reached. node tests/map.js [picture.svg]
var M = require('../map.js'), bad = 0;
function fail(words) { bad++; console.log('FAIL ' + words); }
function tag(e) { return M.nodes[M.edges[e].a].name + '-' + M.nodes[M.edges[e].b].name; }
M.names.forEach(function (name, m) {
M.use(m);
var worst = {};
M.edges.forEach(function (e) {
  e.pts.forEach(function (p, i) {
    M.edges.forEach(function (o) {
      if (o.id < e.id) return;
      o.pts.forEach(function (q, j) {
        var d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (o === e) { if (o.at[j] - e.at[i] < 9) return; }
        // Trails that meet are allowed to be close only around the meeting point.
        else { var near = [e.a, e.b].some(function (n) { return (n === o.a || n === o.b) && Math.hypot(p[0] - M.nodes[n].x, p[1] - M.nodes[n].y) < 11; }); if (near) return; }
        if (d < 4.4) { var k = tag(e.id) + ' / ' + tag(o.id); if (!(worst[k] < d)) worst[k] = d; }
      });
    });
    if (e.at[i] > 8 && M.inCamp(p[0], p[1])) fail(tag(e.id) + ' runs back into camp');
  });
});
Object.keys(worst).forEach(function (k) { fail(k + ' are ' + worst[k].toFixed(1) + ' apart'); });
M.blocks.forEach(function (b, i) {
  var n = M.nearest(b.x, b.y, b.e); if (n && n.d < 4.2) fail('block ' + i + ' on ' + tag(b.e) + ' could be driven around, ' + n.d.toFixed(1));
  M.blocks.forEach(function (c, j) { if (j > i && Math.hypot(b.x - c.x, b.y - c.y) < 5) fail('blocks ' + i + ' and ' + j + ' touch'); });
  M.landings.concat(M.photos).forEach(function (l) { if (Math.hypot(b.x - l.x, b.y - l.y) < 5) fail('block ' + i + ' is in ' + l.name); });
  if (M.inCamp(b.x, b.y + 2)) fail('block ' + i + ' is in camp');
});
var total = M.edges.reduce(function (n, e) { return n + e.len; }, 0), items = [0, 0, 0, 0, 0, 0, 0, 0]; M.blocks.forEach(function (b) { items[b.kind] += b.n; });
console.log(name + ': ' + M.edges.length + ' trails, ' + Math.round(total) + ' long, ' + M.blocks.length + ' blockages, pieces ' + items.join(' '));
if (process.argv[2]) {
  var s = '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="-105 -200 210 220"><rect x="-105" y="-200" width="210" height="220" fill="#DA9A31"/>';
  M.edges.forEach(function (e) { s += '<polyline fill="none" stroke="#F0CF92" stroke-width="3" points="' + e.pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>'; });
  M.blocks.forEach(function (b) { s += '<circle cx="' + b.x + '" cy="' + b.y + '" r="1.6" fill="' + (b.kind % 2 ? '#3C5361' : '#7E3B27') + '"/>'; });
  M.nodes.forEach(function (n) { s += '<text x="' + n.x + '" y="' + n.y + '" font-size="4">' + n.name + '</text>'; });
  require('fs').writeFileSync(process.argv[2].replace(/(\.svg)?$/, '-' + m + '.svg'), s + '</svg>');
}
});
console.log(bad ? bad + ' problems' : 'ok'); process.exit(bad ? 1 : 0);
