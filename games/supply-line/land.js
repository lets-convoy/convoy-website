// New land for Supply Line, once the four tiles in regions.js are built. It never runs out: every tile is made from the
// game's own seed, with something new to build, and now and then goods nobody has made here before.
(function (root) {
  'use strict';
  var DATA = root.SUPPLY_DATA || (typeof require !== 'undefined' && require('./regions.js'));
  var MARK = { timber: 'F', stone: 'R', ore: 'O', sand: 'S', clay: 'C', wheat: 'W' };
  var BASE = ['timber', 'plank', 'stone', 'ore', 'steel'];
  var LIMIT = 170; // Trucks. More than this and a phone can't keep up, nor can anyone watching.

  // New goods come on these tiles, counting from the first new one. A region that never had glass starts with that.
  var FRESH_ON = [0, 1, 3, 5, 7];
  var FRESH = [
    { good: 'glass', unlock: ['sandpit', 'glassworks'], hello: 'There is sand here, so there can be glass.', dig: 'Tap the dune to open a sand pit.', make: 'Build a glassworks on a plot. It makes glass from sand and timber.' },
    { good: 'brick', unlock: ['claypit', 'kiln'], hello: 'There is clay here, so there can be bricks.', dig: 'New here: clay. Tap the clay bank to dig a clay pit.', make: 'Build a kiln on a plot. It makes bricks from clay and timber.' },
    { good: 'bread', unlock: ['farm', 'bakery'], hello: 'Wheat grows here, and the crew is hungry.', dig: 'New here: wheat. Tap the field to start a farm.', make: 'Build a bakery on a plot. It makes bread from wheat and timber.' },
    { good: 'engine', unlock: ['engineshop'], hello: 'This one runs on engines.', make: 'New here: engines. Build an engine shop on a plot. It takes steel and planks.' },
    { good: 'lamp', unlock: ['lampworks'], hello: 'It should shine at night.', make: 'New here: lamps. Build a lampworks on a plot. It takes glass and steel.' }
  ];

  // What can be built. want is what each of its two stages would like, best first: it gets what can be made by then.
  var PROJECTS = [
    { project: 'clocktower', a: 'a clock tower', done: 'clock tower ticking', won: 'The clock tower is ticking', cheer: 'Right on time.', names: ['Tower', 'Clock'], want: [['brick', 'stone', 'plank'], ['engine', 'glass', 'steel', 'plank']] },
    { project: 'greenhouse', a: 'a greenhouse', done: 'greenhouse growing', won: 'The greenhouse is growing', cheer: 'Tomatoes by summer.', names: ['Beds', 'Glasshouse'], want: [['plank', 'brick', 'bread'], ['glass', 'steel', 'bread']] },
    { project: 'market', a: 'a market', done: 'market open', won: 'The market is open', cheer: 'Fresh today.', names: ['Stalls', 'Roof'], want: [['bread', 'plank', 'stone'], ['glass', 'plank', 'brick', 'bread']] },
    { project: 'station', a: 'a station', done: 'station open', won: 'The station is open', cheer: 'All aboard.', names: ['Platform', 'Station house'], want: [['stone', 'steel', 'brick'], ['engine', 'brick', 'glass', 'steel']] },
    { project: 'monument', a: 'a statue of a truck', done: 'statue unveiled', won: 'The statue is unveiled', cheer: 'It looks just like Rust.', names: ['Plinth', 'Statue'], want: [['stone', 'brick', 'bread'], ['steel', 'lamp', 'engine', 'stone']] },
    { project: 'watertower', a: 'a water tower', done: 'water tower full', won: 'The water tower is full', cheer: 'Nobody goes thirsty.', names: ['Legs', 'Tank'], want: [['steel', 'stone', 'brick'], ['plank', 'steel', 'engine']] },
    { project: 'lodge', a: 'a lodge', done: 'lodge open', won: 'The lodge is open', cheer: 'The fire is lit.', names: ['Frame', 'Roof'], want: [['plank', 'stone', 'bread'], ['brick', 'plank', 'lamp', 'bread']] },
    { project: 'mast', a: 'a radio mast', done: 'radio mast on air', won: 'The radio mast is on air', cheer: 'Loud and clear.', names: ['Anchors', 'Mast'], want: [['stone', 'steel', 'bread'], ['steel', 'lamp', 'engine', 'plank']] },
    { project: 'windmill', a: 'a windmill', done: 'windmill turning', won: 'The windmill is turning', cheer: 'Bread for everyone.', names: ['Tower', 'Sails'], want: [['brick', 'stone', 'plank'], ['plank', 'bread', 'steel']] },
    { project: 'wheel', a: 'a big wheel', done: 'big wheel spinning', won: 'The big wheel is spinning', cheer: 'What a view.', names: ['Frame', 'Cabins'], want: [['steel', 'stone', 'brick'], ['glass', 'lamp', 'engine', 'steel']] },
    { project: 'townhall', a: 'a town hall', done: 'town hall open', won: 'The town hall is open', cheer: 'Another town on the map.', names: ['Walls', 'Dome'], want: [['brick', 'stone', 'plank'], ['lamp', 'glass', 'steel', 'stone']] },
    { project: 'cableway', a: 'a cable car', done: 'cable car running', won: 'The cable car is running', cheer: 'Mind the doors.', names: ['Station', 'Cables'], want: [['plank', 'brick', 'stone'], ['engine', 'steel', 'glass']] }
  ];

  var PLACES = {
    gorge: ['Juniper Bench', 'Copper Wash', 'Sagebrush Mesa', 'Coyote Draw', 'Red Shelf', 'Lizard Creek', 'Windgap', 'Pinyon Ridge', 'Dry Fork', 'Raven Point', 'Slickrock', 'Hoodoo Flats'],
    frost: ['Moose Meadow', 'Larch Bowl', 'Icefall Bench', 'Marten Creek', 'Whitebark', 'Snowshoe Flats', 'Elk Saddle', 'Glacier Fork', 'Owl Notch', 'Birch Hollow', 'Cold Spring', 'Far Cirque'],
    bay: ['Clover Down', 'Gull Rock', 'Heather Moor', 'Fern Valley', 'Saltmarsh', 'Otter Creek', 'Chalk Hill', 'Bramble Cross', 'Tern Point', 'Meadowbank', 'Cider Lane', 'Foxglove']
  };

  // A small seeded random number: the same game always gets the same land.
  function random(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Where tile number i goes, column then row. The land grows toward the player, so the mountains stay behind it: down one
  // side and back along the other, and every tile touches the one before.
  function spot(i) {
    var k = 2, n = i - 4;
    while (n >= 2 * k + 1) { n -= 2 * k + 1; k++; }
    var at = n <= k ? [k, n] : [2 * k - n, k];
    return k % 2 ? [at[1], at[0]] : at;
  }

  // Everything it takes to make these goods.
  function chain(goods) {
    var out = {};
    (function add(list) {
      list.forEach(function (g) {
        out[g] = 1;
        Object.keys(DATA.BUILDINGS).forEach(function (k) { if (DATA.BUILDINGS[k].makes === g) add(Object.keys(DATA.BUILDINGS[k].from || {})); });
      });
    })(goods);
    return Object.keys(out);
  }

  // One more tile for a region. tiles are the ones it has.
  function make(region, tiles, seed) {
    var i = tiles.length, extra = i - 4, rnd = random((seed * 7919 + i * 104729) | 0), W = region.tileW, H = region.tileH;
    var had = {};
    tiles.forEach(function (t) { t.stages.forEach(function (g) { g.unlock.forEach(function (u) { if (DATA.BUILDINGS[u]) had[DATA.BUILDINGS[u].makes] = 1; }); }); });
    var fresh = FRESH_ON.indexOf(extra) >= 0 && FRESH.filter(function (f) { return !had[f.good]; })[0] || null;
    if (fresh) had[fresh.good] = 1;

    // Whatever has been built least here, and longest ago.
    var last = {}, times = {};
    tiles.forEach(function (t, n) { last[t.project] = n + 1; times[t.project] = (times[t.project] || 0) + 1; });
    var P = PROJECTS.slice().sort(function (a, b) {
      return (times[a.project] || 0) - (times[b.project] || 0) || (last[a.project] || 0) - (last[b.project] || 0) || PROJECTS.indexOf(a) - PROJECTS.indexOf(b);
    })[0];

    var size = Math.min(2, 1 + extra * 0.06), trucks = tiles.reduce(function (n, t) { return n + t.stages.reduce(function (m, g) { return m + g.trucks; }, 0); }, 0);
    var stages = P.names.map(function (name, k) {
      var want = (fresh ? [fresh.good] : []).concat(P.want[k], ['plank', 'stone', 'steel']).filter(function (g, n, all) { return had[g] && all.indexOf(g) === n; }).slice(0, k + 2), needs = {}, par = 0;
      want.forEach(function (g, n) {
        var deep = chain([g]).length;
        needs[g] = Math.round((k ? 46 : 38) * size * (deep > 4 ? 0.55 : deep > 2 ? 0.75 : 1) * (n ? 0.8 : 1) / 2) * 2;
        par += needs[g] * 2.4 + deep * 14;
      });
      var more = Math.max(0, Math.min(4, LIMIT - trucks));
      trucks += more;
      return { name: name, needs: needs, trucks: more, par: Math.round(par / 10) * 10, unlock: k || !fresh ? [] : fresh.unlock.slice(), lessons: [], tile: i };
    });

    // Every raw good it takes is found here, except that sometimes one has to come from older land.
    var all = chain(Object.keys(stages[0].needs).concat(Object.keys(stages[1].needs))), raws = all.filter(function (g) { return MARK[g]; }), away = '';
    if (extra > 1 && extra % 2 === 0) {
      var could = raws.filter(function (g) { return !fresh || chain([fresh.good]).indexOf(g) < 0; });
      if (could.length) away = could[rnd() * could.length | 0];
    }
    var marks = raws.filter(function (g) { return g !== away; }).map(function (g) { return MARK[g]; });
    if (away !== 'timber') marks.push('F');
    for (var n = Math.max(3, Math.min(5, all.length - raws.length + 1)); n > 0; n--) marks.push('P');

    var at = spot(i), map = null;
    for (n = 0; n < 200 && !map; n++) map = draw(rnd, W, H, marks, n < 160 ? n % 4 : 0, n < 160 ? 1 : 0.4, sides(tiles, at, W, H));

    var names = PLACES[region.id], round = extra / names.length | 0;
    var t = {
      name: (round ? ['Upper ', 'Far ', 'Old ', 'New '][(round - 1) % 4] : '') + names[(extra + seed) % names.length], at: at, project: P.project, thing: P.a.replace(/^an? /, ''), done: P.done, won: P.won, cheer: P.cheer,
      hello: 'Build ' + P.a + '. ' + (fresh ? fresh.hello : away ? 'There is no ' + DATA.GOODS[away].name.toLowerCase() + ' here, so bring it from older land.' : ['The roads you have can help.', 'Everything it takes is close by.', 'The convoys are ready.'][extra % 3]),
      map: map, stages: stages
    };
    function find(mark) { for (var y = 0; y < H; y++) { var x = map[y].indexOf(mark); if (x >= 0) return [x + at[0] * W, y + at[1] * H]; } return null; }
    if (fresh) {
      if (fresh.dig) stages[0].lessons.push({ say: fresh.dig, built: fresh.unlock[0], at: find(MARK[DATA.BUILDINGS[fresh.unlock[0]].makes]) });
      stages[0].lessons.push({ say: fresh.make, built: fresh.unlock[fresh.unlock.length - 1], at: find('P') });
    }
    t.par = stages[0].par + stages[1].par;
    return t;
  }

  // The land next door, by heading: the row of cells along each shared edge.
  function sides(tiles, at, W, H) {
    function by(dx, dy) { return tiles.filter(function (t) { return t.at[0] === at[0] + dx && t.at[1] === at[1] + dy; })[0]; }
    function column(t, x) { return t && t.map.map(function (row) { return row[x]; }).join(''); }
    var up = by(0, -1), down = by(0, 1);
    return [column(by(1, 0), 0), down && down.map[0], column(by(-1, 0), W - 1), up && up.map[H - 1]];
  }

  // Tries one map. style is 0 open, 1 a lake, 2 a ridge with passes, 3 groves. Null if a truck couldn't get everywhere.
  function draw(rnd, W, H, marks, style, busy, side) {
    var g = [], x, y, k, n;
    for (n = 0; n < W * H; n++) g.push('.');
    function inside(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
    function get(x, y) { return inside(x, y) ? g[y * W + x] : ''; }
    function set(x, y, c) { if (get(x, y) === '.') g[y * W + x] = c; }
    function pick(n) { return rnd() * n | 0; }
    // Water at the edge of the land next door runs on a little way.
    [2, 0].forEach(function (d) {
      if (side[d]) for (y = 0; y < H; y++) if (side[d][y] === '~') for (k = 0, n = 2 + pick(3); k < n; k++) set(d ? k : W - 1 - k, y, '~');
    });
    if (side[3]) for (x = 0; x < W; x++) if (side[3][x] === '~') for (k = 0, n = 2 + pick(2); k < n; k++) set(x, k, '~');

    var sx = (W >> 1) - 1 + pick(3), sy = (H >> 1) - 1 + pick(3), spots = [[sx, sy]];
    if (style === 1) {
      var lx = pick(2) ? 2 + pick(2) : W - 4 - pick(2), ly = pick(2) ? 2 + pick(2) : H - 4 - pick(2);
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (Math.hypot((x - lx) * 0.8, y - ly) + rnd() * 0.7 < 2.1 && Math.max(Math.abs(x - sx), Math.abs(y - sy)) > 1) set(x, y, '~');
    }
    if (style === 2) {
      var flat = pick(2), line = pick(2) ? 2 : (flat ? H : W) - 3, gap = 1 + pick(3), long = flat ? W : H;
      for (k = 0; k < long; k++) if ((k + gap) % 5 > 1) { if (flat) set(k, line + (k % 3 === 0 ? 1 : 0) * (pick(3) ? 0 : 1), '^'); else set(line, k, '^'); }
    }
    set(sx, sy, 'B');
    if (get(sx, sy) !== 'B') return null;
    // The spots: away from the edge, from each other and from the site.
    for (k = 0; k < marks.length; k++) {
      for (n = 0; n < 60; n++) {
        x = 1 + pick(W - 2); y = 1 + pick(H - 2);
        if (get(x, y) !== '.' || spots.some(function (s) { return Math.max(Math.abs(s[0] - x), Math.abs(s[1] - y)) < 2 || Math.abs(s[0] - x) + Math.abs(s[1] - y) < 3; })) continue;
        if (marks[k] !== 'P' && Math.max(Math.abs(sx - x), Math.abs(sy - y)) < 3) continue;
        break;
      }
      if (n === 60) return null;
      set(x, y, marks[k]); spots.push([x, y]);
    }
    // Peaks and trees, clear of every spot's sides.
    for (n = (style === 3 ? 7 : 11) * busy | 0; n > 0; n--) {
      x = pick(W); y = pick(H);
      var edge = x < 1 || y < 1 || x > W - 2 || y > H - 2;
      if (spots.some(function (s) { return Math.abs(s[0] - x) + Math.abs(s[1] - y) < 2; }) || Math.max(Math.abs(sx - x), Math.abs(sy - y)) < 2) continue;
      set(x, y, edge || rnd() < 0.55 || style === 3 ? 't' : '^');
      if (style === 3) { set(x + 1, y, 't'); if (pick(2)) set(x, y + 1, 't'); }
    }

    // Can a truck get everywhere?
    var seen = {}, todo = [];
    function go(x, y) { if (get(x, y) === '.' && !seen[y * W + x]) { seen[y * W + x] = 1; todo.push([x, y]); } }
    go(sx, sy + 1);
    while (todo.length) { var o = todo.pop(); go(o[0] + 1, o[1]); go(o[0] - 1, o[1]); go(o[0], o[1] + 1); go(o[0], o[1] - 1); }
    var ok = spots.every(function (s, i) {
      var near = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) { return seen[(s[1] + d[1]) * W + s[0] + d[0]] && inside(s[0] + d[0], s[1] + d[1]); }).length;
      return near >= (i ? 3 : 4);
    });
    // And over to the land next door, with room for several roads.
    side.forEach(function (row, d) {
      if (!row) return;
      var could = 0, can = 0;
      for (var n = 0; n < row.length; n++) if (row[n] === '.') { could++; if (seen[d === 0 ? n * W + W - 1 : d === 2 ? n * W : d === 1 ? (H - 1) * W + n : n]) can++; }
      if (can < Math.min(5, could)) ok = false;
    });
    if (!ok) return null;
    var rows = [];
    for (y = 0; y < H; y++) rows.push(g.slice(y * W, y * W + W).join(''));
    return rows;
  }

  root.SUPPLY_LAND = { make: make, spot: spot, chain: chain, PROJECTS: PROJECTS, LIMIT: LIMIT };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_LAND;
})(typeof window === 'undefined' ? globalThis : window);
