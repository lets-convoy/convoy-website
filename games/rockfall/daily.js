// Today's Mountain: a new one each day, made from a number. days.js lists the number for each date, and every one in it
// has been played by the scripts first (tests/daily.js). Only arithmetic here, so every device makes the same mountain.
//   ROCKFALL_DAILY.today()      the date in New York, as '2027-01-15'
//   ROCKFALL_DAILY.add(date)    adds that day's mountain to ROCKFALL.MAPS and answers its id, or null if there's no such day
//   ROCKFALL_DAILY.make(n)      the mountain for a number
window.ROCKFALL_DAILY = (function () {
  'use strict';
  var SIM = window.ROCKFALL, FIRST = '2026-12-28', TRIES = 3;

  // Each day takes its snow or rock and its pieces from one of the passes. Changing these changes past days too
  var BASES = ['ophir', 'engineer', 'imogene', 'blackbear', 'poughkeepsie'];
  // hill: [radius, height]. v: how fast they drive. amp: how wide they go. river: how far it swings. bend: how long a bend
  var KIN = {
    ophir: { look: 'talus', life: [10, 16], drag: 1.6, nests: 9, rows: [3, 3], woods: 3, trees: 14, crags: 0, tanks: 2, hills: 4, hill: [28, 9], v: [4, 5], amp: [8, 9], river: [16, 26], bend: [100, 130] },
    engineer: { look: 'tundra', life: [12, 18], drag: 1.5, nests: 8, rows: [2, 3], woods: 3, trees: 12, crags: 2, tanks: 6, hills: 4, hill: [29, 9], v: [5, 6], amp: [9, 10], river: [18, 28], bend: [115, 145] },
    imogene: { look: 'alpine', life: [11, 18], drag: 1.4, nests: 8, rows: [2, 3], woods: 7, trees: 18, crags: 2, tanks: 2, hills: 5, hill: [26, 10], v: [5, 6], amp: [10, 10], river: [26, 34], bend: [85, 105] },
    blackbear: { look: 'snow', life: [18, 26], drag: 1.1, nests: 7, rows: [2, 2], woods: 5, trees: 14, crags: 6, tanks: 2, hills: 8, hill: [24, 12], v: [6, 7], amp: [10, 11], river: [24, 34], bend: [90, 110] },
    poughkeepsie: { look: 'redrock', life: [18, 26], drag: 1.1, nests: 7, rows: [2, 2], woods: 4, trees: 11, crags: 7, tanks: 2, hills: 7, hill: [24, 13], v: [7, 8], amp: [9, 10], river: [36, 44], bend: [70, 85] }
  };
  var NAMES = [['Busted Axle', 'Cold Coffee', 'Lost Glove', 'Marmot', 'Dead Battery', 'Burnt Marshmallow', 'Bent Rim', 'Tin Cup', 'Grumpy Elk', 'Loose Lug Nut', 'Soggy Boot', 'Skinned Knuckle', 'Last Biscuit', 'Frozen Mustache', 'Jackrabbit', 'Two Spare', 'Rattlesnake', 'Magpie', 'Flat Tire', 'Old Prospector', 'Moose Jaw', 'Sunburn', 'Whiskey Jack', 'Porcupine'],
    ['Pass', 'Gulch', 'Basin', 'Saddle', 'Notch', 'Draw', 'Hollow', 'Bench']];

  // A small seeded generator, all in whole numbers
  function dice(a) { return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // packs.js makes its mountains here too, with a base and pieces of its own
  function make(n, base, k) {
    var R = dice(Math.imul(n + 1, 0x9E3779B1)), i, side;
    base = base || BASES[n % BASES.length]; k = k || KIN[base];
    function int(a, b) { return Math.floor(a + (b - a + 1) * R()); }
    function flip() { return R() < 0.5 ? -1 : 1; }
    // Spread down the hill, the i'th of so many
    function down(i, many, from, to, give) { return Math.round(from + (to - from) * i / Math.max(1, many - 1)) + int(-give, give); }
    var m = { base: base, seed: n % 100000 + 20, look: k.look, life: k.life, drag: k.drag, river: [int(k.river[0], k.river[1]), int(k.bend[0], k.bend[1])], side: flip(), hills: [], nests: [], woods: [], crags: [], tanks: [], groups: [] };
    m.name = NAMES[0][int(0, NAMES[0].length - 1)] + ' ' + NAMES[1][int(0, NAMES[1].length - 1)];
    side = flip();
    for (i = 0; i < k.hills; i++) { side = -side; m.hills.push([side * int(54, 64), down(i, k.hills, 310, -240, 20), k.hill[0] + int(-3, 3), k.hill[1] + int(-1, 2)]); }
    // Six groups, first one side of the river and then the other, so one boulder has to weave
    side = flip();
    for (i = 0; i < 6; i++) { side = -side; m.groups.push([side * int(21, 34), down(i, 6, 250, -215, 10), int(5, 6), int(k.v[0], k.v[1]), int(k.amp[0], k.amp[1])]); }
    m.nests.push([int(-14, 14), int(345, 370), k.rows[1]]);
    for (i = 1; i < k.nests; i++) m.nests.push([int(-46, 46), down(i - 1, k.nests - 1, 295, -240, 20), int(k.rows[0], k.rows[1])]);
    side = flip();
    for (i = 0; i < k.woods; i++) { side = -side; m.woods.push([side * (R() < 0.7 ? int(52, 64) : int(8, 36)), down(i, k.woods, 290, -240, 25), int(16, 21), k.trees + int(-2, 3)]); }
    side = flip();
    for (i = 0; i < k.crags; i++) { side = -side; m.crags.push([side * (R() < 0.7 ? 58 : int(6, 44)), down(i, k.crags, 300, -190, 20)]); }
    for (i = 0; i < k.tanks; i++) { side = -side; m.tanks.push([side * int(27, 58), down(i, k.tanks, 240, -200, 30)]); }
    m.camp = [int(-24, 24), -325, int(9, 10)];
    m.secret = [flip() * int(28, 34), -270, 5];
    return m;
  }

  var clock;
  function today(now) {
    clock = clock || new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
    var p = {}; clock.formatToParts(now || new Date()).forEach(function (q) { p[q.type] = q.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }
  // Days since 1970, or NaN if that isn't a date
  function count(date) { if (!/^\d{4}-\d\d-\d\d$/.test(date)) return NaN; var t = Date.parse(date + 'T00:00:00Z'); return t === t && new Date(t).toISOString().slice(0, 10) === date ? t / 864e5 : NaN; }
  function date(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function real(d) { var n = count(d); return n >= count(FIRST) && n <= count(today()); }
  function id(d) { return 'daily-' + d; }
  function dateOf(map) { return /^daily-/.test(map) ? String(map).slice(6) : ''; }
  // A day ahead is allowed, because a friend's clock may be past midnight before yours
  function add(d) {
    var n = count(d) - count(FIRST), days = window.ROCKFALL_DAYS;
    if (!(n >= 0 && count(d) <= count(today()) + 1) || !days) return null;
    var key = id(d);
    if (!SIM.MAPS[key]) {
      var m = make(days[n % days.length]);
      m.about = 'Today’s Mountain.'; m.date = d;
      SIM.MAPS[key] = m; window.ROCKFALL_LAND[key] = window.ROCKFALL_LAND[m.base];
    }
    return key;
  }

  return { FIRST: FIRST, TRIES: TRIES, BASES: BASES, KIN: KIN, make: make, today: today, count: count, date: date, real: real, id: id, dateOf: dateOf, add: add };
})();
