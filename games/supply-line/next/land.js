// New land for Supply Line, once the four tiles in regions.js are built. It never runs out: every tile is made from the
// game's own seed, with something new to build, and now and then goods nobody has made here before. Some have a river to
// bridge or mountains to cross, some a town with several projects. Each map has them in its own order, and builds some
// things that no other map does.
(function (root) {
  'use strict';
  var DATA = root.SUPPLY_DATA || (typeof require !== 'undefined' && require('./regions.js'));
  var MARK = { timber: 'F', stone: 'R', ore: 'O', sand: 'S', clay: 'C', wheat: 'W' };
  var BASE = ['timber', 'plank', 'stone', 'ore', 'steel'];
  var LIMIT = 170; // Trucks. More than this and a phone can't keep up, nor can anyone watching.

  // New goods come on these pieces of land, counting from the first new one. A region that never had glass starts with that.
  var FRESH_ON = [0, 1, 2, 3, 4];
  // What a finished place needs looking after for. One of these comes last on every piece of land. It uses a little of
  // everything again and again, every BEAT seconds and so many times over, and goes on ordering afterwards.
  var KEEP = {
    greenhouse: 'Keep it growing', market: 'Keep the shelves full', station: 'Keep the trains running', lodge: 'Keep the fire lit', mast: 'Keep it on air', windmill: 'Keep it turning', wheel: 'Keep it spinning',
    observatory: 'Keep watching the sky', lighthouse: 'Keep it shining', museum: 'Keep it open', icerink: 'Keep it frozen', hotspring: 'Keep it warm', bandstand: 'Keep the band playing', aquarium: 'Keep the octopus fed'
  };
  var BEAT = 8, TIMES = 16;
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
    { project: 'market', a: 'a general store', done: 'general store open', won: 'The general store is open', cheer: 'A bit of everything.', names: ['Stalls', 'Roof'], want: [['bread', 'plank', 'stone'], ['glass', 'plank', 'brick', 'bread']] },
    { project: 'station', a: 'a station', done: 'station open', won: 'The station is open', cheer: 'All aboard.', names: ['Platform', 'Station house'], want: [['stone', 'steel', 'brick'], ['engine', 'brick', 'glass', 'steel']] },
    { project: 'monument', a: 'a statue of a truck', done: 'statue unveiled', won: 'The statue is unveiled', cheer: 'It looks just like Rust.', names: ['Plinth', 'Statue'], want: [['stone', 'brick', 'bread'], ['steel', 'lamp', 'engine', 'stone']] },
    { project: 'watertower', a: 'a water tower', done: 'water tower full', won: 'The water tower is full', cheer: 'Nobody goes thirsty.', names: ['Legs', 'Tank'], want: [['steel', 'stone', 'brick'], ['plank', 'steel', 'engine']] },
    { project: 'lodge', a: 'a lodge', done: 'lodge open', won: 'The lodge is open', cheer: 'The fire is lit.', names: ['Frame', 'Roof'], want: [['plank', 'stone', 'bread'], ['brick', 'plank', 'lamp', 'bread']] },
    { project: 'mast', a: 'a radio mast', done: 'radio mast on air', won: 'The radio mast is on air', cheer: 'Loud and clear.', names: ['Anchors', 'Mast'], want: [['stone', 'steel', 'bread'], ['steel', 'lamp', 'engine', 'plank']] },
    { project: 'windmill', a: 'a windmill', done: 'windmill turning', won: 'The windmill is turning', cheer: 'Bread for everyone.', names: ['Tower', 'Sails'], want: [['brick', 'stone', 'plank'], ['plank', 'bread', 'steel']] },
    { project: 'wheel', a: 'a big wheel', done: 'big wheel spinning', won: 'The big wheel is spinning', cheer: 'What a view.', names: ['Frame', 'Cabins'], want: [['steel', 'stone', 'brick'], ['glass', 'lamp', 'engine', 'steel']] },
    { project: 'townhall', a: 'a town hall', done: 'town hall open', won: 'The town hall is open', cheer: 'Another town on the map.', names: ['Walls', 'Dome'], want: [['brick', 'stone', 'plank'], ['lamp', 'glass', 'steel', 'stone']] },
    { project: 'cableway', a: 'a ski lift', done: 'ski lift running', won: 'The ski lift is running', cheer: 'Tips up!', names: ['Station', 'Cables'], want: [['plank', 'brick', 'stone'], ['engine', 'steel', 'glass']] },
    { project: 'observatory', a: 'an observatory', done: 'observatory open', won: 'The observatory is open', cheer: 'Clear skies tonight.', names: ['Walls', 'Telescope'], want: [['stone', 'brick', 'plank'], ['glass', 'steel', 'engine']] },
    { project: 'lighthouse', a: 'a lighthouse', done: 'lighthouse lit', won: 'The lighthouse is lit', cheer: 'Ships can find us.', names: ['Tower', 'Lamp'], want: [['stone', 'brick', 'plank'], ['glass', 'lamp', 'steel']] },
    { project: 'museum', a: 'a dinosaur museum', done: 'dinosaur museum open', won: 'The dinosaur museum is open', cheer: 'Mind the teeth.', names: ['Hall', 'Skeleton'], want: [['stone', 'brick', 'plank'], ['steel', 'glass', 'engine']] },
    { project: 'balloon', a: 'a balloon field', done: 'balloon flying', won: 'The balloon is up', cheer: 'What a view.', names: ['Landing pad', 'Balloon'], want: [['plank', 'stone', 'brick'], ['engine', 'steel', 'plank']] },
    { project: 'yeti', a: 'a statue of a yeti', done: 'yeti unveiled', won: 'The yeti is unveiled', cheer: 'Nobody has seen a better one.', names: ['Plinth', 'Yeti'], want: [['stone', 'brick', 'plank'], ['steel', 'stone', 'glass']] },
    { project: 'icerink', a: 'an ice rink', done: 'ice rink open', won: 'The ice rink is open', cheer: 'Mind your ankles.', names: ['Boards', 'Ice'], want: [['plank', 'stone', 'steel'], ['lamp', 'glass', 'engine', 'steel']] },
    { project: 'hotspring', a: 'a bathhouse', done: 'bathhouse open', won: 'The bathhouse is open', cheer: 'Warm at last.', names: ['Pool', 'Bathhouse'], want: [['stone', 'brick', 'plank'], ['plank', 'glass', 'bread']] },
    { project: 'boat', a: 'a statue of a boat', done: 'boat unveiled', won: 'The boat is unveiled', cheer: 'All sails and no water.', names: ['Plinth', 'Boat'], want: [['stone', 'brick', 'plank'], ['steel', 'plank', 'engine']] },
    { project: 'bandstand', a: 'a bandstand', done: 'band playing', won: 'The band is playing', cheer: 'Take it from the top.', names: ['Stage', 'Roof'], want: [['plank', 'stone', 'brick'], ['steel', 'glass', 'bread']] },
    { project: 'aquarium', a: 'an aquarium', done: 'aquarium open', won: 'The aquarium is open', cheer: 'Say hello to the octopus.', names: ['Tanks', 'Hall'], want: [['glass', 'stone', 'brick'], ['glass', 'steel', 'engine']] }
  ];

  // Each map's order of new land, and what it builds first. The three of its own are no other map's. A town starts with the
  // main things every town has.
  var ORDER = { gorge: ['river', 'big', 'town', 'pass', 'plain'], frost: ['pass', 'town', 'plain', 'river', 'big'], bay: ['town', 'river', 'big', 'pass', 'plain'] };
  var OWN = { gorge: ['museum', 'monument', 'balloon'], frost: ['yeti', 'icerink', 'hotspring', 'observatory'], bay: ['bandstand', 'boat', 'aquarium', 'lighthouse'] };
  var TOWN = ['townhall', 'greenhouse', 'market'];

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

  // The kinds of land take turns. A river has a bridge to build and something else on the far side, mountains have a pass
  // the same way, a town has three projects, and a big job has four stages.
  var GROUND = { name: 'Groundwork', want: ['stone', 'plank', 'brick'] }, GRAND = { name: 'Grand opening', want: ['steel', 'glass', 'engine', 'lamp', 'bread', 'plank'] };
  var PASS = { project: 'pass', cross: '^', a: 'a pass', done: 'pass open', won: 'The pass is open', cheer: 'Over the top we go.', names: ['Cutting', 'Road'], want: [['stone', 'plank'], ['stone', 'steel']] };
  var BRIDGE = { project: 'bridge', cross: '~', a: 'a bridge', done: 'bridge open', won: 'The bridge is open', cheer: 'Here they come.', names: ['Piers', 'Span'], want: [['stone', 'plank'], ['steel', 'plank']] };
  function thing(P) { return P.a.replace(/^(an?|the) /, ''); }
  function list(words) { return words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }

  // One more tile for a region. tiles are the ones it has. Later projects on the same land come as tiles too, marked part.
  function make(region, tiles, seed) {
    var before = tiles[tiles.length - 1];
    if (before.parts && before.parts.length) return Object.assign({}, before.parts[0], { parts: before.parts.slice(1) });
    var lands = tiles.filter(function (t) { return !t.part; }), i = lands.length, extra = lands.filter(function (t) { return !t.grand; }).length - 4, rnd = random((seed * 7919 + i * 104729) | 0), W = region.tileW, H = region.tileH;
    var had = {};
    tiles.forEach(function (t) { t.stages.forEach(function (g) { g.unlock.forEach(function (u) { if (DATA.BUILDINGS[u]) had[DATA.BUILDINGS[u].makes] = 1; }); }); });
    // Then the grand project, once for each map, after everything else has had its turn.
    var big = !tiles.some(function (t) { return t.grand; }), left = DATA.GRAND - tiles.length;
    if (big && left <= 0) return grand(region, tiles, i, extra, rnd, had);
    var fresh = FRESH_ON.indexOf(extra) >= 0 && FRESH.filter(function (f) { return !had[f.good]; })[0] || null;
    if (fresh) had[fresh.good] = 1;
    var home = region.id.split('-')[0], order = ORDER[home], kind = order[lands.filter(function (t) { return t.kind && !t.grand; }).length % order.length];
    var many = kind === 'plain' || kind === 'big' ? 2 : 3; // Projects on this land.
    if (big && many === 3 && (left < 3 || left === 4)) { kind = 'plain'; many = 2; } // So the grand one opens right on time.
    if (big && many === 2 && (left === 1 || left === 3)) { kind = 'plain'; many = left; }

    // Whatever has been built least here, and longest ago.
    var last = {}, times = {};
    tiles.forEach(function (t, n) { last[t.project] = n + 1; times[t.project] = (times[t.project] || 0) + 1; });
    // Other maps' own things never come up here. The towns have theirs, so they aren't built alone first.
    var theirs = [].concat.apply([], Object.keys(OWN).filter(function (k) { return k !== home; }).map(function (k) { return OWN[k]; }));
    function rank(P) { var n = OWN[home].indexOf(P.project); return n >= 0 ? n : TOWN.indexOf(P.project) >= 0 ? 100 : 10 + PROJECTS.indexOf(P); }
    var turns = PROJECTS.filter(function (P) { return theirs.indexOf(P.project) < 0; }).sort(function (a, b) {
      return (times[a.project] || 0) - (times[b.project] || 0) || (last[a.project] || 0) - (last[b.project] || 0) || rank(a) - rank(b);
    });
    var cross = kind === 'river' ? BRIDGE : kind === 'pass' ? PASS : null, towns = lands.filter(function (t) { return t.kind === 'town'; }).length;
    var jobs = cross ? [cross] : kind !== 'town' || towns ? [] : TOWN.map(function (id) { return PROJECTS.filter(function (P) { return P.project === id; })[0]; }), main = cross ? 1 : 0;
    if (jobs.length < many) {
      var last1 = turns.filter(function (P) { return KEEP[P.project] && (many === 1 || P !== turns[0]); })[0];
      jobs = jobs.concat(turns.filter(function (P) { return P !== last1; }).slice(0, many - jobs.length - 1), last1);
    }

    var size = Math.min(2, 1 + extra * 0.06) * (kind === 'town' ? 0.65 : 1), trucks = tiles.reduce(function (n, t) { return n + t.stages.reduce(function (m, g) { return m + g.trucks; }, 0); }, 0), used = {};
    // A little of two things, or three once the map is bigger, at every beat. More of what is easy to make.
    function keeping(P) {
      var needs = {}, par = BEAT * TIMES + 60;
      P.want[1].concat('plank', 'stone', 'steel').filter(function (g, n, all) { return had[g] && all.indexOf(g) === n; }).slice(0, extra < 3 ? 2 : 3).forEach(function (g, n) {
        var deep = chain([g]).length, more = region.bays ? (extra > 5 ? 2 : extra > 2 ? 1 : 0) : 0; // Where buildings only take so many trucks, one of a kind can't keep up.
        needs[g] = TIMES * (region.bays ? (deep > 4 ? 1 + (more > 1) : deep > 2 ? 2 + (more > 0) : 4 + more) : deep > 2 ? 1 : 2); used[g] = 1; par += 15;
      });
      return { name: KEEP[P.project], needs: needs, steady: TIMES, trucks: 0, par: par, unlock: [], lessons: [], tile: i };
    }
    var orders = jobs.map(function (P, j) {
      var end = j === jobs.length - 1, steps = P.names.map(function (name, k) { return { name: name, want: P.want[k], k: k, big: 1 }; });
      if (end) steps = [{ name: P.names[1], want: P.want[0], k: 0, big: 0.8 }];
      else if (kind === 'big') steps = [{ name: GROUND.name, want: GROUND.want, k: 0, big: 1 }, { name: steps[0].name, want: steps[0].want, k: 1, big: 1.1 }, { name: steps[1].name, want: steps[1].want, k: 1, big: 1.25 }, { name: GRAND.name, want: GRAND.want, k: 1, big: 1.4 }];
      return steps.map(function (step, k) {
        var base = !!P.cross, want = (fresh && j === main ? [fresh.good] : []).concat(step.want, ['plank', 'stone', 'steel']).filter(function (g, n, all) { return had[g] && !(base && fresh && g === fresh.good) && all.indexOf(g) === n; }).slice(0, base ? 2 : step.k + 2), needs = {}, par = 0;
        want.forEach(function (g, n) {
          var deep = chain([g]).length;
          needs[g] = Math.round((step.k ? 46 : 38) * size * step.big * (deep > 4 ? 0.55 : deep > 2 ? 0.75 : 1) * (n ? 0.8 : 1) / 2) * 2;
          par += needs[g] * 3 + deep * 17; used[g] = 1;
        });
        var more = Math.max(0, Math.min(region.bays ? 1 : kind === 'town' ? 2 : 3, LIMIT - trucks));
        trucks += more;
        return { name: step.name, needs: needs, trucks: more, par: Math.round(par / 10) * 10, unlock: k || !fresh || j !== main ? [] : fresh.unlock.slice(), lessons: [], tile: i };
      }).concat(end ? keeping(P) : []);
    });

    // Land is good for one thing, and there may be some of a second. Everything else comes from older land.
    var all = chain(Object.keys(used)), raws = all.filter(function (g) { return MARK[g]; }), dug = fresh && fresh.dig ? DATA.BUILDINGS[fresh.unlock[0]].makes : '';
    if (!raws.length) raws = ['timber', 'stone']; // Only with neighbors (near.js), when all it takes comes from them.
    var could = raws.filter(function (g) { return g !== dug; }), rich = dug || could.splice(rnd() * could.length | 0, 1)[0], second = could.length ? could[rnd() * could.length | 0] : '';
    var near = [MARK[rich], MARK[rich], 'P', 'P'], far = cross ? ['b', 'b', 'P'] : [];
    if (second) near.push(MARK[second]);
    if (!cross) for (var b = 1; b < many; b++) near.push('b');
    if (!cross) near.push('P');

    var at = spot(i), map = null, side = sides(tiles, at, W, H), n;
    var shape = rnd() * SHAPES.length | 0; // Each shape gets its turn at it, and then the plain corner.
    for (n = 0; n < 400 && !map; n++) map = cross ? river(rnd, W, H, n < 200 ? near : near.slice(1), far, side, cross.cross, n < 300 ? (shape + (n / 75 | 0)) % SHAPES.length : 0) : draw(rnd, W, H, near, n < 160 ? n % 4 : 0, n < 160 ? 1 : 0.4, side);
    if (!map) { kind = 'plain'; if (cross) { jobs.shift(); orders.shift(); } main = 0; for (n = 0; n < 400 && !map; n++) map = draw(rnd, W, H, [MARK[rich], 'P', 'P'].concat(jobs.slice(1).map(function () { return 'b'; })), 0, 0.4, side); cross = null; }
    var down = cross && map.down;
    map = puddles(rnd, W, H, map);

    function find(mark, skip) { for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (map[y][x] === mark && !(skip-- > 0)) return [x, y]; return null; }
    function there(p) { return [p[0] + at[0] * W, p[1] + at[1] * H]; }
    var names = PLACES[home], round = extra / names.length | 0, name = (round ? ['Upper ', 'Far ', 'Old ', 'New '][(round - 1) % 4] : '') + names[(extra + seed) % names.length];
    var parts = jobs.map(function (P, j) {
      var stages = orders[j], hello;
      if (cross) hello = j ? (kind === 'river' ? 'Now over the bridge' : 'Now through the pass') + (j > 1 ? ' again: ' : ': ') + 'build ' + P.a + ' on the far side.' : kind === 'river' ? 'A river cuts this land in two, so build a bridge.' : 'Mountains cut this land in two, so build a pass.';
      else if (kind === 'town') hello = j ? 'Next for the town: ' + P.a + '.' : 'Build a town: ' + list(jobs.map(function (p) { return p.a; })) + '.';
      else if (j) hello = 'Now ' + P.a + ', on the same land.';
      else hello = (kind === 'big' ? 'A big one, in four stages: build ' : 'Build ') + P.a + '.';
      if (j === jobs.length - 1) hello += ' Once it’s built, keep it supplied.';
      if (fresh && j === main) {
        if (kind !== 'town' || !fresh.dig) hello += ' ' + fresh.hello;
        if (fresh.dig) stages[0].lessons.push({ say: fresh.dig, built: fresh.unlock[0], at: there(find(MARK[dug], 0)) });
        stages[0].lessons.push({ say: fresh.make, built: fresh.unlock[fresh.unlock.length - 1], at: there(find('P', 0)) });
      }
      if (!j) hello += ' Good land for ' + DATA.GOODS[rich].name.toLowerCase() + ', and the rest comes from older land.';
      var t = { name: name, at: at, project: P.project, thing: thing(P), done: P.done, won: P.won, cheer: P.cheer, hello: hello, stages: stages, par: stages.reduce(function (n, g) { return n + g.par; }, 0) };
      if (P.cross) t.down = down;
      if (j) { t.part = true; t.spot = find('b', j - 1); } else { t.map = map; t.kind = kind; t.rich = rich; }
      return t;
    });
    parts[0].parts = parts.slice(1);
    return parts[0];
  }

  // The grand project: five stages that between them need nearly everything the map can make. It stands on a plot three
  // cells wide and two deep, marked g, right behind its site.
  function grand(region, tiles, i, extra, rnd, had) {
    var P = region.grand, W = region.tileW, H = region.tileH, at = spot(i), side = sides(tiles, at, W, H), map = null;
    var best = ['lamp', 'engine', 'bread', 'brick', 'glass'].filter(function (g) { return had[g]; }), trucks = tiles.reduce(function (n, t) { return n + t.stages.reduce(function (m, g) { return m + g.trucks; }, 0); }, 0);
    function fancy(n) { return best.length ? best[n % best.length] : 'steel'; }
    var wants = [['stone', 'plank'], ['steel', 'plank', fancy(2)], ['stone', 'steel', fancy(1)], [fancy(0), 'plank', fancy(2)], [fancy(0), fancy(1), 'steel']];
    var stages = P.names.map(function (name, k) {
      var needs = {}, par = 0, more = Math.max(0, Math.min(region.bays ? 2 : 3, LIMIT - trucks));
      wants[k].concat('stone', 'plank').filter(function (g, n, all) { return all.indexOf(g) === n; }).slice(0, k ? 3 : 2).forEach(function (g, n) {
        var deep = chain([g]).length;
        needs[g] = Math.round((46 + k * 6) * (deep > 4 ? 0.55 : deep > 2 ? 0.75 : 1) * (n ? 0.85 : 1) * (region.bays ? 0.7 : 1) / 2) * 2; par += needs[g] * 3 + deep * 17;
      });
      trucks += more;
      return { name: name, needs: needs, trucks: more, par: Math.round(par / 10) * 10, unlock: [], lessons: [], tile: i };
    });
    var raws = ['timber', 'stone', 'ore'], rich = raws[rnd() * 3 | 0];
    for (var n = 0; n < 600 && !map; n++) map = plotted(draw(rnd, W, H, [MARK[rich], MARK[rich], 'P', 'P', 'P'].slice(0, n < 300 ? 5 : 3), 0, 0.5, side), W, H);
    var names = PLACES[region.id.split('-')[0]];
    return {
      name: names[(extra + tiles.length) % names.length], at: at, project: P.project, thing: thing(P), done: P.done, won: P.won, cheer: P.cheer, grand: true, kind: 'grand', rich: rich, map: puddles(rnd, W, H, map), parts: [], stages: stages,
      par: stages.reduce(function (n, g) { return n + g.par; }, 0), hello: 'Build ' + P.a + ' in five stages, with the best of everything you make.'
    };
  }
  // Clears the plot behind the site. Null if something stands there, or if it cuts anything off.
  function plotted(map, W, H) {
    if (!map) return null;
    var g = map.join('').split(''), c = g.indexOf('B'), ok = c > W * 3 && c % W > 1 && c % W < W - 2, seen = {}, todo = [c + W], rows = [];
    for (var y = 1; y < 3; y++) for (var x = -1; x < 2; x++) { if (g[c - y * W + x] !== '.') ok = false; g[c - y * W + x] = 'g'; }
    if (!ok || g[c + W] !== '.' || g[c - 1] !== '.' || g[c + 1] !== '.') return null;
    function next(o) { return [o % W ? o - 1 : -1, o % W < W - 1 ? o + 1 : -1, o - W, o + W]; }
    seen[c + W] = 1;
    while (todo.length) next(todo.pop()).forEach(function (n) { if (g[n] === '.' && !seen[n]) { seen[n] = 1; todo.push(n); } });
    if (!g.every(function (k, n) { return k === '.' ? seen[n] || !next(n).some(function (m) { return seen[m]; }) : !/[FROSCWP]/.test(k) || next(n).filter(function (m) { return seen[m]; }).length > 1; })) return null;
    for (y = 0; y < H; y++) rows.push(g.slice(y * W, y * W + W).join(''));
    return rows;
  }

  // Mud, in a patch or two. It never blocks anything: trucks just go slower.
  function puddles(rnd, W, H, map) {
    var g = map.join('').split(''), rows = [];
    for (var n = 1 + (rnd() * 2 | 0); n > 0; n--) {
      var c = rnd() * g.length | 0, size = 5 + rnd() * 4 | 0, tries = 0;
      while (g[c] !== '.' && tries++ < 60) c = rnd() * g.length | 0;
      for (tries = 0; size > 0 && tries < 60; tries++) {
        if (g[c] === '.') { g[c] = 'm'; size--; }
        var d = rnd() * 4 | 0, x = c % W + [1, 0, -1, 0][d], y = (c / W | 0) + [0, 1, 0, -1][d];
        if (x >= 0 && y >= 0 && x < W && y < H && (g[y * W + x] === '.' || g[y * W + x] === 'm')) c = y * W + x;
      }
    }
    for (n = 0; n < H; n++) rows.push(g.slice(n * W, n * W + W).join(''));
    return rows;
  }

  // The ways a river or a ridge can lie, two cells wide: which cells it covers, and where the crossing can go. In each, the
  // site is on row 4 and the water or peaks are straight below it.
  function band(top) { return function (x, y) { var a = top(Math.max(0, x - 1)), b = top(x); return y >= Math.min(a, b) && y <= Math.max(a, b) + 1; }; }
  var SHAPES = [
    { at: function (x, y) { return y >= 5 && x >= 3 && (y < 7 || x < 5); }, from: 6, to: 9 }, // Round a corner.
    { at: band(function () { return 5; }), from: 3, to: 8 }, // Straight across.
    { at: band(function (x) { return x < 3 ? 7 : 5; }), from: 5, to: 9 }, // With a step at one end.
    { at: band(function (x) { return x > 8 ? 7 : 5; }), from: 3, to: 7 } // Or at the other.
  ];
  // Land cut in two. It is drawn with the far side below, then turned so that the far side is away from the land that is
  // open already. Null if it didn't work out.
  function river(rnd, W, H, near, far, side, wall, shape) {
    var g = [], x, y, n, spots = [], flipX = !!side[0] && !side[2], flipY = !!side[1] && !side[3];
    function pick(n) { return rnd() * n | 0; }
    var S = SHAPES[shape];
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) g.push(S.at(x, y) ? wall : '.');
    function get(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? '' : g[y * W + x]; }
    function put(mark, x0, y0, x1, y1) {
      for (var n = 0; n < 60; n++) {
        x = x0 + pick(x1 - x0 + 1); y = y0 + pick(y1 - y0 + 1);
        if (get(x, y) !== '.' || spots.some(function (s) { return Math.max(Math.abs(s[0] - x), Math.abs(s[1] - y)) < 2 || Math.abs(s[0] - x) + Math.abs(s[1] - y) < 3; })) continue;
        g[y * W + x] = mark; spots.push([x, y]); return true;
      }
      return false;
    }
    var bx = S.from + pick(Math.min(S.to, W - 3) - S.from + 1), west = shape ? 1 : 6;
    g[4 * W + bx] = 'B'; spots.push([bx, 4], [bx, 7]); // The far end of the bridge has to stay clear.
    if (!far.every(function (m) { return put(m, west, m === 'b' ? 9 : 8, W - 2, H - 2); })) return null;
    if (!near.every(function (m, i) { return i % 3 === 2 ? put(m, 1, 5, 1, H - 2) || put(m, 1, 1, W - 2, 3) : put(m, 1, 1, W - 2, 3); })) return null;
    for (n = 8; n > 0; n--) {
      x = pick(W); y = pick(H);
      if (get(x, y) === '.' && !spots.some(function (s) { return Math.abs(s[0] - x) + Math.abs(s[1] - y) < 2; }) && Math.max(Math.abs(bx - x), Math.abs(4 - y)) > 1) g[y * W + x] = pick(2) || wall === '^' ? 't' : '^'; // Only pines beside a ridge, so it reads as one.
    }
    // Everything on each side can be reached, and so can the land next door.
    var seen = {}, todo = [];
    function go(x, y) { if (get(x, y) === '.' && !seen[y * W + x]) { seen[y * W + x] = 1; todo.push([x, y]); } }
    function flood(x, y) { go(x, y); while (todo.length) { var o = todo.pop(); go(o[0] + 1, o[1]); go(o[0] - 1, o[1]); go(o[0], o[1] + 1); go(o[0], o[1] - 1); } }
    flood(bx, 3); if (seen[7 * W + bx]) return null;
    var top = 0, left = 0;
    for (n = 0; n < W; n++) if (seen[n]) top++;
    for (n = 0; n < H; n++) if (seen[n * W]) left++;
    if (top < 7 || left < 6) return null;
    flood(bx, 7);
    if (!spots.every(function (s) { return g[s[1] * W + s[0]] === '.' || [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) { return get(s[0] + d[0], s[1] + d[1]) === '.' && seen[(s[1] + d[1]) * W + s[0] + d[0]]; }).length >= 3; })) return null;
    var rows = [];
    for (y = 0; y < H; y++) { var row = g.slice(y * W, y * W + W); if (flipX) row.reverse(); rows.push(row.join('')); }
    if (flipY) rows.reverse();
    rows.down = !flipY;
    // Next door may have a peak or a pond just where this land is open.
    var W1 = W - 1, H1 = H - 1, ok = true;
    side.forEach(function (edge, d) {
      if (!edge) return;
      var could = 0, can = 0;
      for (var n = 0; n < edge.length; n++) if (edge[n] === '.') { could++; var a = d === 0 ? W1 : d === 2 ? 0 : n, b = d === 1 ? H1 : d === 3 ? 0 : n; if (seen[(flipY ? H1 - b : b) * W + (flipX ? W1 - a : a)]) can++; }
      if (can < Math.min(4, could)) ok = false;
    });
    return ok ? rows : null;
  }

  // The land next door, by heading: the row of cells along each shared edge.
  function sides(tiles, at, W, H) {
    function by(dx, dy) { return tiles.filter(function (t) { return t.map && t.at[0] === at[0] + dx && t.at[1] === at[1] + dy; })[0]; }
    function column(t, x) { return t && dry(t.map.map(function (row) { return row[x]; }).join('')); }
    function dry(row) { return row && row.replace(/m/g, '.'); }
    var up = by(0, -1), down = by(0, 1);
    return [column(by(1, 0), 0), down && dry(down.map[0]), column(by(-1, 0), W - 1), up && dry(up.map[H - 1])];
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

  root.SUPPLY_LAND = { PLACES: PLACES, make: make, spot: spot, chain: chain, PROJECTS: PROJECTS, LIMIT: LIMIT, BEAT: BEAT };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_LAND;
})(typeof window === 'undefined' ? globalThis : window);
