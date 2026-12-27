// Today's race: a new circuit of four stages for every date, made from the date and nothing else, so everyone gets the same roads.
//   HOT_DAILY.today(now)      the date in New York, as '2027-01-15'
//   HOT_DAILY.circuit(date)   { id, date, name, stages: [four stages, like the ones in stages.js] }
// `node games/no-way-back/tests/daily.js` races every date ahead of time. A stage that isn't fair is made again, and ROLLS remembers how often.
// PAST DAYS MUST NEVER CHANGE: people have times on them. To make the days better, add a new version that starts on a later date.
// Only + - * / and rounding decide what a road is made of. Sines differ a little between browsers, and then so would the roads.
window.HOT_DAILY = (function () {
  'use strict';
  var ROAD = window.CONVOY_ROAD, S = ROAD.S, B = ROAD.B, JUMP = ROAD.JUMP, LAY = window.HOT_LAY;
  var FIRST = '2026-12-27';   // the first day there is
  var LONG = [2000, 2300];    // metres in a stage, so that every day takes about as long
  // How often each stage of a day was made again, for the days that needed it: '0100' is the second stage, once
  var ROLLS = {
    // ROLLS BEGIN
    '2026-12-27': '0010', '2026-12-28': '0111', '2026-12-29': '0001', '2026-12-30': '0001', '2026-12-31': '3200', '2027-01-01': '1000', '2027-01-02': '1000', '2027-01-03': '0110',
    '2027-01-04': '3000', '2027-01-06': '0100', '2027-01-08': '0010', '2027-01-09': '0011', '2027-01-10': '2001', '2027-01-11': '2210', '2027-01-12': '0002', '2027-01-17': '0010',
    '2027-01-19': '0200', '2027-01-20': '0020', '2027-01-21': '0200', '2027-01-24': '0001', '2027-01-25': '1000', '2027-01-26': '0100', '2027-01-27': '0101', '2027-01-30': '0220',
    '2027-01-31': '0002', '2027-02-01': '0010', '2027-02-04': '0200', '2027-02-05': '0002', '2027-02-07': '0121', '2027-02-09': '0100', '2027-02-10': '0102', '2027-02-11': '0010',
    '2027-02-13': '0100', '2027-02-16': '0100', '2027-02-17': '1101', '2027-02-18': '1100', '2027-02-19': '0010', '2027-02-20': '0020', '2027-02-23': '0020', '2027-02-24': '0010',
    '2027-02-25': '0310', '2027-02-26': '0010', '2027-02-27': '1000', '2027-02-28': '1001', '2027-03-01': '0020', '2027-03-02': '0010', '2027-03-04': '1120', '2027-03-05': '0101',
    '2027-03-06': '0002', '2027-03-07': '0310', '2027-03-08': '0010', '2027-03-09': '0001', '2027-03-12': '2200', '2027-03-16': '0015', '2027-03-18': '1100', '2027-03-20': '0001',
    '2027-03-21': '0202', '2027-03-22': '1001', '2027-03-24': '1000', '2027-03-25': '0110', '2027-03-26': '1000', '2027-03-27': '0003', '2027-03-28': '0110', '2027-03-29': '0100',
    '2027-03-30': '0100', '2027-03-31': '1020', '2027-04-01': '0100', '2027-04-02': '0030', '2027-04-03': '1300', '2027-04-04': '0020', '2027-04-05': '0010', '2027-04-06': '1000',
    '2027-04-10': '0200', '2027-04-11': '0002', '2027-04-12': '1000', '2027-04-14': '0101', '2027-04-15': '0001', '2027-04-16': '0010', '2027-04-17': '0101', '2027-04-18': '0110',
    '2027-04-19': '0001', '2027-04-20': '0102', '2027-04-21': '0100', '2027-04-22': '2101', '2027-04-23': '0010', '2027-04-25': '0011', '2027-04-26': '0100', '2027-04-27': '0100',
    '2027-04-28': '0020', '2027-04-30': '0020', '2027-05-02': '2011', '2027-05-03': '0200', '2027-05-04': '0010', '2027-05-05': '0013', '2027-05-06': '0002', '2027-05-07': '2100',
    '2027-05-08': '1100', '2027-05-10': '0106', '2027-05-11': '0002', '2027-05-12': '1000', '2027-05-15': '0001', '2027-05-17': '0001', '2027-05-19': '1210', '2027-05-20': '1001',
    '2027-05-21': '0011', '2027-05-22': '0100', '2027-05-24': '3001', '2027-05-25': '0011', '2027-05-26': '0010', '2027-05-27': '0100', '2027-05-28': '0001', '2027-05-30': '0100',
    '2027-05-31': '1000', '2027-06-01': '0100', '2027-06-02': '0101', '2027-06-03': '1000', '2027-06-04': '1000', '2027-06-05': '3100', '2027-06-06': '1000', '2027-06-07': '0001',
    '2027-06-08': '0100', '2027-06-09': '4101', '2027-06-11': '0010', '2027-06-15': '0011', '2027-06-16': '0011', '2027-06-17': '1000', '2027-06-19': '1001', '2027-06-20': '0020',
    '2027-06-22': '0010', '2027-06-23': '2500', '2027-06-24': '0050', '2027-06-25': '2000', '2027-06-26': '0100', '2027-06-27': '1010', '2027-06-28': '0101', '2027-06-29': '0010',
    '2027-06-30': '2004', '2027-07-02': '1200', '2027-07-03': '0001', '2027-07-05': '0001', '2027-07-07': '2010', '2027-07-08': '2110', '2027-07-09': '1000', '2027-07-11': '0101',
    '2027-07-13': '0001', '2027-07-14': '0100', '2027-07-15': '0002', '2027-07-16': '1111', '2027-07-17': '0020', '2027-07-20': '0110', '2027-07-23': '1110', '2027-07-26': '0043',
    '2027-07-29': '0110', '2027-07-30': '0011', '2027-07-31': '1000', '2027-08-01': '0311', '2027-08-03': '0100', '2027-08-04': '1000', '2027-08-05': '2000', '2027-08-06': '0010',
    '2027-08-07': '0010', '2027-08-08': '0100', '2027-08-10': '0104', '2027-08-11': '2101', '2027-08-13': '0010', '2027-08-14': '0100', '2027-08-15': '0010', '2027-08-16': '0100',
    '2027-08-17': '0020', '2027-08-18': '0001', '2027-08-19': '0212', '2027-08-20': '1001', '2027-08-21': '1001', '2027-08-22': '0001', '2027-08-23': '0110', '2027-08-24': '0100',
    '2027-08-25': '0600', '2027-08-26': '0020', '2027-08-27': '1000', '2027-08-28': '0001', '2027-08-30': '0010', '2027-09-01': '0002', '2027-09-02': '1001', '2027-09-03': '0001',
    '2027-09-04': '0011', '2027-09-05': '1023', '2027-09-08': '0203', '2027-09-10': '0001', '2027-09-11': '0001', '2027-09-16': '0001', '2027-09-17': '0001', '2027-09-18': '0100',
    '2027-09-22': '1001', '2027-09-23': '0001', '2027-09-24': '0200', '2027-09-25': '0010', '2027-09-26': '0110', '2027-09-28': '0011', '2027-09-30': '0100', '2027-10-01': '0320',
    '2027-10-02': '1030', '2027-10-06': '0010', '2027-10-07': '1100', '2027-10-11': '0110', '2027-10-12': '0002', '2027-10-14': '0010', '2027-10-15': '0021', '2027-10-16': '0021',
    '2027-10-17': '0200', '2027-10-18': '0002', '2027-10-20': '0020', '2027-10-21': '1010', '2027-10-22': '1010', '2027-10-23': '0020', '2027-10-27': '0203', '2027-10-29': '0100',
    '2027-10-30': '0241', '2027-10-31': '0010', '2027-11-01': '0010', '2027-11-03': '0002', '2027-11-04': '1110', '2027-11-06': '0011', '2027-11-07': '1000', '2027-11-09': '1000',
    '2027-11-13': '0101', '2027-11-15': '2000', '2027-11-17': '0002', '2027-11-18': '2000', '2027-11-19': '0101', '2027-11-21': '0001', '2027-11-22': '0150', '2027-11-24': '0110',
    '2027-11-25': '0001', '2027-11-26': '0110', '2027-11-27': '0013', '2027-11-28': '0010', '2027-11-29': '1100', '2027-11-30': '0101', '2027-12-01': '0011', '2027-12-02': '0100',
    '2027-12-04': '0101', '2027-12-05': '0001', '2027-12-06': '0100', '2027-12-07': '0100', '2027-12-08': '0101', '2027-12-10': '0200', '2027-12-12': '0010', '2027-12-13': '0100',
    '2027-12-14': '1021', '2027-12-16': '0004', '2027-12-17': '1101', '2027-12-20': '0002', '2027-12-21': '0001', '2027-12-22': '2010', '2027-12-23': '1000', '2027-12-25': '0112',
    '2027-12-26': '0021', '2027-12-27': '1120', '2027-12-30': '0011', '2027-12-31': '0001', '2028-01-01': '1000', '2028-01-03': '0101', '2028-01-04': '0010', '2028-01-05': '1010',
    '2028-01-06': '0020', '2028-01-07': '1001', '2028-01-08': '0121', '2028-01-09': '0100', '2028-01-10': '0110', '2028-01-11': '0201', '2028-01-12': '0040', '2028-01-13': '0011',
    '2028-01-17': '2120', '2028-01-19': '0100', '2028-01-20': '3210', '2028-01-21': '0202', '2028-01-23': '0010', '2028-01-26': '0110', '2028-01-28': '2000', '2028-01-29': '0013',
    '2028-01-30': '0100', '2028-02-01': '0120', '2028-02-02': '0200', '2028-02-03': '0003', '2028-02-04': '1100', '2028-02-05': '0001', '2028-02-06': '1110', '2028-02-07': '0110',
    '2028-02-08': '0001', '2028-02-09': '1000', '2028-02-10': '1100', '2028-02-11': '0200', '2028-02-12': '1001', '2028-02-14': '0002', '2028-02-18': '1100', '2028-02-19': '0100',
    '2028-02-20': '0100', '2028-02-21': '1101', '2028-02-22': '0010', '2028-02-23': '0110', '2028-02-24': '0001', '2028-02-26': '0100', '2028-02-27': '0040', '2028-02-28': '0010',
    '2028-02-29': '0020', '2028-03-01': '0100', '2028-03-02': '1100', '2028-03-03': '0010', '2028-03-04': '0011', '2028-03-05': '1310', '2028-03-06': '1052', '2028-03-07': '0011',
    '2028-03-08': '0120', '2028-03-09': '1200', '2028-03-10': '0010', '2028-03-14': '0100', '2028-03-16': '0002', '2028-03-17': '0010', '2028-03-18': '0101', '2028-03-19': '0200',
    '2028-03-20': '0012', '2028-03-21': '0211', '2028-03-22': '0001', '2028-03-23': '0002', '2028-03-24': '0010', '2028-03-25': '0102', '2028-03-27': '0010', '2028-03-28': '0200',
    '2028-03-29': '1211', '2028-03-31': '0010', '2028-04-02': '0010', '2028-04-03': '2210', '2028-04-04': '0100', '2028-04-05': '1001', '2028-04-06': '0010', '2028-04-07': '0010',
    '2028-04-08': '0010', '2028-04-09': '1000', '2028-04-10': '0200', '2028-04-11': '1050', '2028-04-13': '4101', '2028-04-15': '0200', '2028-04-16': '0001', '2028-04-19': '0001',
    '2028-04-20': '0300', '2028-04-21': '1100', '2028-04-23': '0010', '2028-04-24': '1100', '2028-04-25': '1000', '2028-04-26': '3001', '2028-04-27': '0200', '2028-04-30': '0100',
    '2028-05-01': '0120', '2028-05-02': '0101', '2028-05-03': '1300', '2028-05-04': '0011', '2028-05-05': '0200', '2028-05-06': '0001', '2028-05-07': '0010', '2028-05-08': '0010',
    '2028-05-09': '0100', '2028-05-10': '0201', '2028-05-11': '1121', '2028-05-12': '1101', '2028-05-13': '0001', '2028-05-14': '0100', '2028-05-15': '0002', '2028-05-17': '2000',
    '2028-05-18': '0001', '2028-05-19': '0100', '2028-05-20': '0010', '2028-05-21': '0201', '2028-05-22': '0001', '2028-05-24': '0012', '2028-05-27': '2002', '2028-05-30': '0002',
    '2028-05-31': '0061', '2028-06-02': '0001', '2028-06-03': '0003', '2028-06-05': '2000', '2028-06-06': '0110', '2028-06-07': '1131', '2028-06-08': '0100', '2028-06-09': '1001',
    '2028-06-10': '0100', '2028-06-11': '0001', '2028-06-12': '1110', '2028-06-13': '0020', '2028-06-14': '1110', '2028-06-15': '0001', '2028-06-16': '4120', '2028-06-18': '1030',
    '2028-06-19': '2000', '2028-06-20': '0001', '2028-06-21': '2010', '2028-06-22': '2002', '2028-06-23': '0102', '2028-06-24': '1101', '2028-06-25': '0011', '2028-06-26': '1000',
    '2028-06-27': '0002', '2028-06-28': '0130', '2028-06-29': '2000', '2028-06-30': '0200', '2028-07-01': '0001', '2028-07-03': '1200', '2028-07-05': '0100', '2028-07-06': '2002',
    '2028-07-07': '0100', '2028-07-09': '0011', '2028-07-11': '0200', '2028-07-12': '1000', '2028-07-13': '0300', '2028-07-15': '0100', '2028-07-16': '2010', '2028-07-17': '0100',
    '2028-07-18': '0240', '2028-07-19': '1000', '2028-07-20': '2550', '2028-07-21': '0002', '2028-07-23': '0100', '2028-07-24': '0111', '2028-07-26': '0202', '2028-07-27': '1000',
    '2028-07-28': '0200', '2028-07-29': '1000', '2028-07-30': '0100', '2028-07-31': '0201', '2028-08-01': '0001', '2028-08-02': '0400', '2028-08-03': '1000', '2028-08-04': '0100',
    '2028-08-06': '0200', '2028-08-07': '0010', '2028-08-08': '0030', '2028-08-09': '1000', '2028-08-10': '0001', '2028-08-12': '0001', '2028-08-13': '0020', '2028-08-14': '2010',
    '2028-08-16': '0020', '2028-08-17': '0100', '2028-08-18': '0100', '2028-08-19': '1101', '2028-08-20': '0010', '2028-08-21': '0210', '2028-08-22': '0001', '2028-08-23': '0100',
    '2028-08-24': '0110', '2028-08-25': '0001', '2028-08-26': '0101', '2028-08-29': '0100', '2028-08-30': '0100', '2028-08-31': '0010', '2028-09-01': '1100', '2028-09-02': '0020',
    '2028-09-03': '0100', '2028-09-04': '0010', '2028-09-05': '0002', '2028-09-06': '3000', '2028-09-07': '0100', '2028-09-10': '0010', '2028-09-11': '0010', '2028-09-12': '0101',
    '2028-09-14': '1000', '2028-09-15': '0300', '2028-09-16': '0001', '2028-09-17': '0010', '2028-09-19': '0110', '2028-09-20': '0010', '2028-09-21': '0010', '2028-09-22': '1001',
    '2028-09-23': '4000', '2028-09-24': '0110', '2028-09-27': '1000', '2028-09-28': '1111', '2028-09-29': '1012', '2028-09-30': '0001', '2028-10-01': '0001', '2028-10-02': '1010',
    '2028-10-03': '1000', '2028-10-04': '0003', '2028-10-06': '0001', '2028-10-08': '0011', '2028-10-09': '0010', '2028-10-10': '0310', '2028-10-11': '1100', '2028-10-12': '0001',
    '2028-10-13': '0036', '2028-10-15': '0002', '2028-10-16': '0001', '2028-10-17': '0030', '2028-10-20': '0010', '2028-10-22': '0020', '2028-10-24': '0102', '2028-10-26': '2000',
    '2028-10-28': '0002', '2028-10-29': '0011', '2028-10-30': '0101', '2028-11-01': '0100', '2028-11-03': '0101', '2028-11-04': '0112', '2028-11-05': '0212', '2028-11-06': '0001',
    '2028-11-07': '0210', '2028-11-08': '0200', '2028-11-09': '0001', '2028-11-13': '0200', '2028-11-14': '0001', '2028-11-16': '0110', '2028-11-18': '0010', '2028-11-19': '0020',
    '2028-11-20': '0001', '2028-11-22': '1021', '2028-11-24': '0102', '2028-11-25': '0011', '2028-11-26': '0201', '2028-11-27': '0600', '2028-11-29': '1001', '2028-11-30': '0001',
    '2028-12-01': '2111', '2028-12-03': '0200', '2028-12-04': '0210', '2028-12-05': '0001', '2028-12-06': '0050', '2028-12-07': '0100', '2028-12-08': '2110', '2028-12-09': '0001',
    '2028-12-11': '0010', '2028-12-13': '1002', '2028-12-14': '0111', '2028-12-15': '0010', '2028-12-16': '2010', '2028-12-17': '1310', '2028-12-18': '1000', '2028-12-19': '0100',
    '2028-12-20': '1010', '2028-12-22': '0201', '2028-12-24': '0100', '2028-12-25': '0100', '2028-12-26': '0211', '2028-12-27': '2000', '2028-12-28': '0011', '2028-12-29': '0020'
    // ROLLS END
  };

  var CHECKED = '2028-12-30'; // every day up to here has been raced

  // ---------- Dates ----------

  var clock; // Eastern time, daylight saving and all
  function today(now) {
    clock = clock || new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
    var o = {}; clock.formatToParts(now == null ? new Date() : new Date(now)).forEach(function (p) { o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day;
  }
  // Days since 1970, or NaN if there's no such date
  function count(date) { if (!/^\d{4}-\d\d-\d\d$/.test(date)) return NaN; var t = Date.parse(date + 'T00:00:00Z'); return t === t && new Date(t).toISOString().slice(0, 10) === date ? t / 864e5 : NaN; }
  function date(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function real(d, now) { var n = count(d); return n >= count(FIRST) && n <= count(today(now)); }

  // ---------- Chance ----------

  function dice(text) {
    var seed = 2166136261, i; for (i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
    function next() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    return {
      chance: function (p) { return next() < p; }, way: function () { return next() < 0.5 ? -1 : 1; },
      int: function (a, b) { return a + Math.floor(next() * (b - a + 1)); }, pick: function (l) { return l[Math.floor(next() * l.length)]; }
    };
  }

  // ---------- Sections ----------

  // A road is put together from these. Each is a few pieces that are good to drive in that order, and starts and ends on an ordinary bit of road.
  //   g: { r: chance, up: 1 climbing, -1 going down or 0 level, hard: how steep, 0 to 1, turn(deg): which way to bend so the road doesn't wander back into itself }
  function out(way) { return way > 0 ? -1 : 1; } // the outside of a bend, where the drop is
  function rise(g, len, a, b) { return Math.round(len * g.up * (a + (b - a) * g.hard)); } // up or down, between two slopes
  var SECTIONS = {
    sweepers: function (g) { var r = g.r, a = r.int(45, 75), l = r.int(70, 110), l2 = r.int(60, 100), R = r.int(60, 100); return [B(R, g.turn(a), rise(g, 90, 0.03, 0.08)), S(l, rise(g, l, 0.05, 0.14)), B(r.int(55, 90), g.turn(r.int(40, 70)), rise(g, 80, 0.03, 0.08)), S(l2, rise(g, l2, 0.04, 0.12))]; },
    hairpins: function (g) {
      var r = g.r, list = [], n = r.int(2, 3); while (n--) { var a = g.turn(r.int(95, 125)), l = r.int(85, 115), R = r.int(28, 36); list.push(B(R, a, rise(g, 60, 0.08, 0.17), { drop: out(a) }), S(l, rise(g, l, 0.14, 0.3), { drop: 0 })); } return list;
    },
    // A fast run into a tight corner, twice. Whoever never brakes finds out here
    corners: function (g) { var r = g.r, a = r.int(80, 105), l = r.int(80, 110); return [S(r.int(90, 120), rise(g, 100, 0, 0.06)), B(r.int(29, 35), g.turn(a), 0), S(l, rise(g, l, 0.03, 0.12)), B(r.int(29, 36), g.turn(r.int(80, 105)), 0), S(50, 0)]; },
    steep: function (g) { var r = g.r, l = r.int(90, 125), a = g.turn(r.int(40, 65)), up = g.up || 1; g = { r: r, up: up, hard: g.hard }; return [S(l, rise(g, l, 0.2, 0.33)), S(45, 2 * up), B(r.int(55, 80), a, rise(g, 70, 0.03, 0.08)), S(60, rise(g, 60, 0.03, 0.1))]; },
    rollers: function (g) { var r = g.r, h = r.int(12, 17), h2 = r.int(11, 16); return [S(60, h), S(30, 0), S(60, -h), S(50, 0), S(60, h2), S(30, 0), S(60, -h2), S(30, 0)]; },
    esses: function (g) { var r = g.r, a = r.int(50, 75); return [B(r.int(42, 55), g.turn(a), rise(g, 60, 0, 0.06)), B(r.int(42, 55), g.turn(-0.9 * a), rise(g, 60, 0, 0.06)), S(r.int(60, 90), rise(g, 70, 0.03, 0.12))]; },
    shelf: function (g) { var r = g.r, a = g.turn(r.int(45, 70)), l = r.int(80, 120); return [S(l, rise(g, l, 0.03, 0.08), { drop: 2 }), B(r.int(75, 110), a, rise(g, 100, 0, 0.05)), S(60, rise(g, 60, 0, 0.05), { drop: 0 })]; },
    ford: function (g) { var r = g.r, h = r.int(4, 9); return [S(60, -h), S(r.int(20, 28), 0, { on: 'water' }), S(65, h + r.int(0, 4)), B(r.int(60, 90), g.turn(r.int(35, 60)), 0)]; },
    river: function (g) { var r = g.r, h = r.int(7, 12), side = r.way(); return [S(65, -h), S(r.int(44, 50), 0, { on: 'river', half: side, flow: side * r.int(20, 29) / 10 }), S(65, h + r.int(0, 3)), B(r.int(50, 75), g.turn(r.int(40, 70)), 0), S(50, 0)]; },
    // Deep on one side, then on the other
    braid: function (g) { var r = g.r, side = r.way(), f = r.int(20, 27) / 10; return [S(65, -8), S(50, 0, { on: 'river', half: side, flow: side * f }), S(34, 0), S(50, 0, { on: 'river', half: -side, flow: -side * f }), S(65, 9), B(r.int(60, 80), g.turn(r.int(40, 65)), 0)]; },
    jump: function (g) { var r = g.r, j = r.pick([[12, 0.2, 2], [14, 0.2, 3], [16, 0.2, 3], [16, 0.22, 4], [18, 0.22, 4]]); return [S(70, 4)].concat(JUMP(j[0], j[1], j[2]), [S(70, -10), B(r.int(60, 90), g.turn(r.int(45, 70)), 0), S(50, 0)]); },
    bridge: function (g) { var r = g.r; return [S(50, 3), S(72, 0, { bridge: true }), S(55, 2), B(r.int(55, 85), g.turn(r.int(45, 75)), rise(g, 70, 0, 0.06))]; },
    canyon: function (g) { var r = g.r, a = r.int(55, 75); return [S(60, rise(g, 60, 0, 0.06), { wall: 1 }), B(r.int(42, 50), g.turn(a), 0), S(r.int(50, 80), rise(g, 60, 0, 0.05)), B(r.int(42, 50), g.turn(-a), 0), S(50, 2), S(40, 0, { wall: 0 })]; },
    shed: function (g) { var r = g.r, l = r.int(88, 104), side = r.way(); return [S(50, rise(g, 50, 0, 0.08)), S(l, rise(g, l, 0.02, 0.07), { on: 'gravel', wall: 2, drop: side }), S(50, 0, { wall: 0, drop: 0 }), B(r.int(50, 75), g.turn(r.int(45, 75)), rise(g, 70, 0, 0.08))]; },
    ice: function (g) { var r = g.r, l = r.int(60, 80); return [S(40, 0), S(l, 0, { on: 'ice' }), S(60, rise(g, 60, 0.03, 0.12)), B(r.int(50, 70), g.turn(r.int(40, 60)), 0)]; },
    lake: function (g) { var r = g.r, w = g.wide; return [S(60, -8), S(70, 0, { on: 'ice', wide: 9 }), B(r.int(105, 125), g.turn(r.int(45, 60)), 0, { on: 'ice' }), S(50, 0, { on: 'ice' }), S(60, 8, { wide: w })]; },
    mud: function (g) { var r = g.r; return [S(r.int(80, 100), 0, { on: 'mud', half: r.way() }), S(50, rise(g, 50, 0, 0.1)), B(r.int(45, 65), g.turn(r.int(50, 75)), rise(g, 60, 0, 0.06)), S(50, 0)]; },
    drift: function (g) { var r = g.r, l = r.int(80, 95); return [S(l, rise(g, l, 0.02, 0.12), { on: 'powder', half: r.way() }), S(40, 0), B(r.int(48, 65), g.turn(r.int(45, 70)), rise(g, 60, 0, 0.08))]; },
    sand: function (g) { var r = g.r; return [S(r.int(80, 105), 0, { on: 'sand', half: r.way() }), S(40, 0), B(r.int(60, 85), g.turn(r.int(40, 65)), rise(g, 80, 0, 0.06)), S(50, 0)]; },
    scree: function (g) { var r = g.r, l = r.int(90, 115); return [S(l, rise(g, l, 0.12, 0.28), { on: 'scree' }), S(40, 0), B(r.int(50, 70), g.turn(r.int(45, 75)), rise(g, 60, 0, 0.08)), S(50, rise(g, 50, 0, 0.1))]; }
  };

  // ---------- Landscapes ----------

  // look: from land.js. kin: a day never has two of a kind. must: always there. may: the rest. on: the ground. hard: how steep, 0 to 1. shape: how the stage goes up and down.
  // calm: how much nerve the others have in bends. rough: how much of a stage's average speed the road breaks up at
  var ANY = ['sweepers', 'esses', 'corners', 'hairpins'];
  var LANDS = {
    hills: { look: 'hills', kin: 'green', wide: 6, must: ['ford', 'sweepers', 'corners'], may: ANY.concat(['bridge', 'mud', 'rollers', 'ford']), hard: 0.25, litter: ['hay', 'log', 'rock'], elk: 1, nouns: ['Creek', 'Hollow', 'Farm Road', 'Meadow'] },
    aspens: { look: 'aspens', kin: 'green', wide: 6, must: ['river', 'esses', 'corners'], may: ANY.concat(['ford', 'mud', 'bridge']), hard: 0.3, litter: ['log', 'rock'], elk: 1, nouns: ['Grove', 'Creek', 'Valley', 'Bend'] },
    mesa: { look: 'mesa', kin: 'red', wide: 6, must: ['hairpins', 'shelf'], may: ANY.concat(['sand', 'rollers', 'canyon']), hard: 0.3, litter: ['rock'], nouns: ['Mesa', 'Bluff', 'Bench', 'Point'] },
    badlands: { look: 'badlands', kin: 'dry', wide: 5.5, must: ['canyon', 'sand', 'corners'], may: ANY.concat(['ford', 'bridge', 'shelf']), hard: 0.3, litter: ['rock'], nouns: ['Gulch', 'Badlands', 'Draw', 'Narrows'] },
    creek: { look: 'creek', kin: 'sand', on: 'sand', wide: 7, must: ['braid', 'rollers', 'corners'], may: ['sweepers', 'esses', 'corners', 'river', 'rollers', 'ford'], hard: 0.25, litter: ['log', 'rock'], nouns: ['Wash', 'Flats', 'Creek', 'Sandbar'] },
    dunes: { look: 'dunes', kin: 'sand', on: 'sand', wide: 6.5, must: ['rollers', 'shelf', 'corners'], may: ['sweepers', 'rollers', 'esses', 'hairpins', 'corners'], hard: 0.35, litter: ['rock'], nouns: ['Dunes', 'Sands', 'Hump', 'Bowl'] },
    forest: { look: 'forest', kin: 'green', wide: 5.5, must: ['mud', 'bridge', 'corners'], may: ANY.concat(['ford', 'mud', 'river']), hard: 0.35, litter: ['log', 'log', 'rock'], elk: 1, nouns: ['Woods', 'Fork', 'Timber', 'Backwoods'] },
    alpine: { look: 'alpine', kin: 'high', wide: 5.5, must: ['steep', 'hairpins', 'ford'], may: ANY.concat(['steep', 'shelf', 'scree']), hard: 0.8, litter: ['rock', 'rock', 'log'], elk: 1, nouns: ['Pass', 'Notch', 'Saddle', 'Shoulder'] },
    summit: { look: 'summit', kin: 'high', wide: 5.5, must: ['jump', 'shelf', 'steep', 'corners'], may: ANY.concat(['steep', 'scree', 'jump']), hard: 0.8, litter: ['rock'], nouns: ['Summit', 'Ridge', 'Divide', 'Crest'] },
    talus: { look: 'talus', kin: 'high', on: 'scree', wide: 5.5, must: ['hairpins', 'steep', 'jump'], may: ANY.concat(['steep', 'shelf']), hard: 0.8, litter: ['rock'], nouns: ['Grade', 'Rockslide', 'Slope', 'Boulders'] },
    storm: { look: 'storm', kin: 'dry', wide: 5.5, must: ['river', 'canyon', 'hairpins'], may: ANY.concat(['mud', 'river', 'bridge']), hard: 0.7, litter: ['rock', 'log'], nouns: ['Canyon', 'Gorge', 'Chasm', 'Gulch'] },
    slickrock: { look: 'slickrock', kin: 'red', on: 'rock', wide: 6, must: ['jump', 'rollers', 'steep', 'corners'], may: ANY.concat(['jump', 'sand', 'shelf']), hard: 0.7, litter: ['rock'], nouns: ['Ridges', 'Slabs', 'Domes', 'Ledges'] },
    redrock: { look: 'redrock', kin: 'red', on: 'rock', wide: 6, must: ['steep', 'jump', 'hairpins'], may: ANY.concat(['sand', 'steep', 'rollers']), hard: 0.85, litter: ['rock'], nouns: ['Hill', 'Rim', 'Steps', 'Rock'] },
    dusk: { look: 'dusk', kin: 'dry', on: 'rock', wide: 5.5, must: ['hairpins', 'jump', 'canyon'], may: ANY.concat(['sand', 'shelf', 'steep']), hard: 0.75, litter: ['rock'], nouns: ['Lookout', 'Terrace', 'Spur', 'Butte'] },
    cinder: { look: 'cinder', kin: 'fire', on: 'scree', wide: 6.5, must: ['steep', 'jump', 'rollers', 'corners'], may: ANY.concat(['shelf', 'sand']), hard: 0.75, litter: ['rock'], nouns: ['Cone', 'Ash Heap', 'Crater', 'Cinders'] },
    lava: { look: 'lava', kin: 'fire', on: 'rock', wide: 5.5, must: ['jump', 'bridge', 'steep', 'corners'], may: ANY.concat(['jump', 'canyon', 'bridge']), hard: 0.7, litter: ['rock'], nouns: ['Lava Beds', 'Furnace', 'Flow', 'Vent'] },
    forestfog: { look: 'forestfog', kin: 'green', wide: 5.5, must: ['ford', 'mud', 'hairpins'], may: ANY.concat(['bridge', 'river']), hard: 0.5, litter: ['log', 'rock'], elk: 1, nouns: ['Fork', 'Timber', 'Hollow', 'Woods'] },
    aspenfog: { look: 'aspenfog', kin: 'green', wide: 6, must: ['river', 'braid', 'corners'], may: ANY.concat(['ford', 'bridge']), hard: 0.45, litter: ['log', 'rock'], elk: 1, nouns: ['Crossing', 'Grove', 'Bottoms', 'Marsh'] },
    summitcloud: { look: 'summitcloud', kin: 'high', wide: 5.5, must: ['jump', 'steep', 'shelf', 'corners'], may: ANY.concat(['scree', 'steep']), hard: 0.75, litter: ['rock'], nouns: ['Ridge', 'Divide', 'Summit', 'Overlook'] },
    snow: { look: 'snow', kin: 'snow', on: 'snow', wide: 6, must: ['hairpins', 'shed', 'ice'], may: ANY.concat(['shelf', 'steep']), hard: 0.5, litter: ['rock'], elk: 1, nouns: ['Pass', 'Basin', 'Snowfield', 'Saddle'] },
    powder: { look: 'powder', kin: 'snow', on: 'snow', wide: 6, must: ['drift', 'hairpins', 'steep'], may: ANY.concat(['drift', 'ice']), hard: 0.6, litter: ['rock', 'log'], elk: 1, nouns: ['Hill', 'Bowl', 'Basin', 'Chutes'] },
    frozen: { look: 'frozen', kin: 'snow', on: 'snow', wide: 6, must: ['lake', 'river', 'steep', 'corners'], may: ANY.concat(['drift', 'ice']), hard: 0.5, litter: ['log', 'rock'], nouns: ['Lake', 'Pond', 'Shore', 'Bay'] },
    blizzard: { look: 'blizzard', kin: 'snow', on: 'snow', wide: 6, must: ['shed', 'drift', 'ice', 'corners'], may: ANY.concat(['bridge', 'steep']), hard: 0.5, litter: ['rock', 'log'], elk: 1, nouns: ['Pass', 'Gap', 'Whiteout', 'Divide'] },
    night: { look: 'night', kin: 'green', wide: 5.5, must: ['ford', 'hairpins', 'bridge'], may: ANY.concat(['mud', 'canyon', 'rollers']), hard: 0.5, litter: ['rock', 'log'], elk: 1, nouns: ['Trail', 'Backroad', 'Shortcut', 'Detour'] },
    talusnight: { look: 'talusnight', kin: 'high', on: 'scree', wide: 5.5, must: ['hairpins', 'jump', 'steep'], may: ANY.concat(['shelf', 'hairpins']), hard: 0.75, litter: ['rock'], nouns: ['Grade', 'Descent', 'Rockslide', 'Slope'] },
    lavanight: { look: 'lavanight', kin: 'fire', on: 'rock', wide: 5.5, must: ['jump', 'canyon', 'bridge', 'corners'], may: ANY.concat(['steep', 'jump']), hard: 0.65, litter: ['rock'], nouns: ['Furnace', 'Embers', 'Lava Beds', 'Chimney'] },
    eruption: { look: 'eruption', kin: 'fire', on: 'scree', wide: 6, must: ['steep', 'jump', 'shelf', 'corners'], may: ANY.concat(['bridge', 'steep']), hard: 0.8, litter: ['rock'], nouns: ['Crater', 'Rim', 'Caldera', 'Volcano'] }
  };
  // A day starts gentle, goes up into the mountains twice, and ends in bad weather or the dark. Each list is gone through in turn, skipping what's like another stage that day.
  var OPEN = ['hills', 'badlands', 'aspens', 'dunes', 'mesa', 'forest', 'creek'];
  var HIGH = ['alpine', 'redrock', 'storm', 'cinder', 'summit', 'slickrock', 'dusk', 'talus', 'lava'];
  var WILD = ['snow', 'night', 'blizzard', 'talusnight', 'powder', 'aspenfog', 'eruption', 'frozen', 'forestfog', 'lavanight', 'summitcloud'];

  function lands(n) {
    var list = [], kin = {}; function take(from, i) { while (kin[LANDS[from[i % from.length]].kin]) i++; var name = from[i % from.length]; kin[LANDS[name].kin] = 1; list.push(name); }
    take(OPEN, n); take(WILD, n * 3); take(HIGH, n * 2); take(HIGH, n * 2 + 5); return [list[0], list[2], list[3], list[1]];
  }

  // ---------- Names ----------

  // Four a day, in turn, so none comes round again for weeks
  var PHRASES = ('Bent Axle|Lost Hubcap|Second Breakfast|Wrong Turn|Uncle’s Shortcut|Flat Tire|Borrowed Jack|Last Biscuit|Loose Lug Nut|Damp Map|Missing Mile|Backseat Driver|Cracked Mirror|Tall Tale|Empty Thermos|Leaky Canteen|' +
    'Burnt Toast|Rusty Spoon|Grumpy Goat|Left Glove|Squeaky Brake|One Headlight|Bad Idea|Tuesday’s|Nap Time|Lukewarm Soup|Stray Sock|Busted Cooler|Loud Uncle|Honest Mistake|Half Tank|Spare Key|' +
    'Beans Again|Wobbly Wheel|No Refunds|Good Enough|Broken Compass|Dented Fender|Lonesome Boot|Mild Panic|Stubborn Mule|Crooked Hat|Forgotten Lunch|Soggy Pancake|Ranger’s Sigh|Hold My Coffee|Trailer Hitch|Duct Tape|' +
    'Long Lunch|Coyote’s Laugh|Loose Change|Sore Thumb|Grandma’s Warning|Low Gear|Snack Break|Two Left Boots|Quiet Please|Cold Chili|Sleepy Bear|Mystery Rattle|Bumper Sticker|Slow Leak|Raccoon’s Pantry|Gravel Lunch|' +
    'Hiccup|Extra Pickle|Cousin’s|Mosquito|Tangled Rope|Lost Mitten|Fair Warning|Squirrel’s|Dropped Wrench|Cheap Sunglasses|Tin Cup|Whoops|Shaky Ladder|Not Today|Old Mattress|Banjo|' +
    'Sticky Door|Fifth Wheel|Hungry Moose|Late Again|Backwards Hat|Prickly Pear|Knuckle|Burnt Marshmallow|Dusty Elbow|Elbow Grease|Trust Fall|Marmot’s|Vague Directions|Untied Lace|Bald Tire|Loose Cannon|' +
    'Lazy Badger|Sunburned Knee|Hasty Exit|Muffler|Wet Matches|Porcupine|Jumper Cable|Rattlesnake|Three Mile Yawn|Snoring Tent|Skeptical Owl|Tipped Canoe|Quick Detour|Stale Donut|Sideways|Crumpled Map|' +
    'Buttered Side|Cricket’s|Double Knot|Pocket Lint|Rumble Seat|Hangry|Tailgate|Slippery Dan|Tired Legs|Magpie|Almost There|Itchy Sweater|Cowlick|Dry Creek Joke|Muddy Paw|Chipped Tooth|' +
    'Loose Gravel|Oily Rag|Big Shrug|Campfire Story|Beaver’s|Final Notice|Grease Spot|Lopsided|Thirsty Horse|Bucket|Dizzy Crow|Fence Post|Bottom Bunk|Expired Coupon|Warm Lemonade|Shortcut Sam’s|' +
    'Bootlace|Turnip|Overdue|Speed Trap|Hot Seat|Stumble|Tumbleweed|Folding Chair|Lunchbox|Cactus Hug|Gopher’s|Last Clean Shirt|Wishbone|Ten Penny|Thunder Mug|Plan B').split('|');
  var ABOUT = {
    river: ['The river wants a passenger. Keep to the pale water.', 'Cross where it’s pale. Swim where it isn’t.'], braid: ['Two rivers for the price of one.', 'Deep on one side, then deep on the other.'],
    jump: ['Some of the road is missing. Bring speed.', 'There’s a gap in the plan, and in the road.'], bridge: ['The bridge is fine. Probably.', 'Wooden bridge, long way down.'],
    canyon: ['Down between the walls, where the echoes live.', 'Narrow enough to touch both sides. Please don’t.'], shed: ['Through the snow shed and out the other side.', 'Snow, a roof, then more snow.'],
    lake: ['Across the lake, while it’s still a floor.', 'The lake is frozen. Mostly.'], ice: ['The shiny bits are ice. The rest is snow.', 'Brake early, then earlier than that.'], drift: ['Deep powder on one side. Choose the other.', 'The snowplow gave up about here.'],
    steep: ['Up until it isn’t. Get a run at it.', 'Steep enough to see your own tailgate.'], hairpins: ['Corners that end where they started.', 'Left, right, and do it all again.'], shelf: ['A nice view on the side with no road.', 'Don’t look down until you’ve parked.'],
    rollers: ['Bumps with ambitions.', 'Up, down, and a little sideways.'], ford: ['Wet feet by the halfway point.', 'A splash or two, then the hills.'], mud: ['Half the road is mud. Guess which half.', 'Bring boots.'],
    sand: ['Soft sand where you least want it.', 'Half road, half beach.'], scree: ['Loose rock, all the way.', 'The hillside is moving. So should you.'], corners: ['Fast, then suddenly not.', 'Two corners you’ll remember.'], sweepers: ['Wide, friendly bends. To begin with.', 'Settle in and let it flow.'], esses: ['It wriggles.', 'Never straight for long.']
  };

  // ---------- Putting a stage together ----------

  // Close enough to a sine, and exactly the same everywhere
  function sine(deg) { deg = deg - 360 * Math.floor(deg / 360); var way = 1; if (deg > 180) { deg -= 180; way = -1; } var a = deg * (180 - deg); return way * 4 * a / (40500 - a); }
  // Where the road goes, every 10 metres or so, to see that it keeps clear of itself
  function clear(road) {
    var x = 0, z = 0, y = 0, th = 0, pts = [], from = 0, i, j;
    [[40, 0, 0]].concat(road, [[150, 0, 0]]).forEach(function (p) { var n = Math.ceil(p[0] / 10), d = p[0] / n; for (var i = 0; i < n; i++) { var t = th + p[1] * (i + 0.5) / n; x += sine(t) * d; z += sine(t + 90) * d; y += p[2] / n; from += d; pts.push([x, z, y, from]); } th += p[1]; });
    for (i = 0; i < pts.length; i++) for (j = i + 7; j < pts.length; j++) { var a = pts[i], b = pts[j]; if (b[3] - a[3] < 75) continue; var dx = a[0] - b[0], dz = a[1] - b[1], far = 34 + Math.abs(a[2] - b[2]) * 0.35; if (dx * dx + dz * dz < far * far) return false; }
    return true;
  }
  // How fast it can be driven, roughly, in metres a second. The road breaks up behind everyone at a share of this
  var FAST = { gravel: 27, rock: 27.5, sand: 23.5, snow: 24.5, ice: 26, wood: 27, scree: 24.5, mud: 21, powder: 22, water: 17, river: 20 }, HOLD = { gravel: 7.4, rock: 7.8, sand: 5.8, snow: 4.7, ice: 3.1, scree: 5.5, mud: 5.2 };
  function pace(road, base) {
    var len = 0, time = 3; road.forEach(function (p) {
      var on = p[3] && p[3].on || base, v = FAST[on]; if (p[1]) { var R = p[0] * 135 / Math.abs(p[1]) / Math.PI, w = Math.sqrt((HOLD[on] || 6) * R) * 1.12; if (w < v) v = w; }
      var g = p[2] / p[0]; if (g > 0.1) v -= (g - 0.1) * 22; len += p[0]; time += p[0] / v;
    }); return len / time;
  }

  function layout(L, r, slot) {
    var road = [], len = 0, head = 0, last = '', used = {}, target = r.int(LONG[0], LONG[1] - 120), shape = r.pick(slot === 0 ? ['roll', 'over'] : ['over', 'over', 'down', 'up', 'under']), queue = L.must.slice(), want, i;
    var g = { r: r, wide: L.wide, hard: L.hard, up: 0, turn: function (deg) { var way = deg < 0 ? -(g.way || 1) : head > 40 ? -1 : head < -40 ? 1 : r.way(); deg = Math.round(Math.abs(deg)) * way; g.way = way; head += deg; return deg; } };
    function add(list) { list.forEach(function (p) { road.push(p); len += p[0]; }); }
    add([S(r.int(120, 140), r.int(2, 8), { wide: L.wide })]);
    for (i = queue.length - 1; i > 0; i--) { var j = r.int(0, i), q = queue[i]; queue[i] = queue[j]; queue[j] = q; }
    while (len < target - 230) {
      var f = len / target; g.up = shape === 'up' ? 1 : shape === 'down' ? -1 : shape === 'over' ? (f < 0.5 ? 1 : -1) : shape === 'under' ? (f < 0.5 ? -1 : 1) : r.way();
      // One of everything promised comes first, with other things between
      if (queue.length && (r.chance(0.6) || (target - 230 - len) < queue.length * 300)) want = queue.shift(); else do want = r.pick(L.may); while (want === last || (used[want] || 0) > 1 && want !== 'sweepers' && want !== 'esses');
      last = want; used[want] = (used[want] || 0) + 1; add(SECTIONS[want](g));
    }
    var a = g.turn(r.int(40, 65)); add([B(r.int(60, 85), a, -2), S(130, 0)]);
    return queue.length || len < LONG[0] - 60 || len > LONG[1] + 60 ? null : { road: road, used: used, len: len };
  }

  // Nobody can dodge something at the bottom of a steep drop, or stop for it
  function fair(road, m) { var at = 0; return road.every(function (p) { var from = at; at += p[0]; return p[2] / p[0] > -0.17 || m < from - 10 || m > at + 70; }); }

  function stage(day, slot, land, name, roll) {
    var L = LANDS[land], r = dice('v1 ' + day + ' ' + slot + ' ' + roll), made, st, i;
    for (i = 0; i < 400; i++) {
      made = layout(L, r, slot); if (!made || !clear(made.road)) continue;
      st = { id: 'day-' + day + '-' + (slot + 1), name: name, look: L.look, on: L.on || 'gravel', haul: slot ? 1.9 : 1.2, sharp: 4, things: [], falls: [], litter: L.litter, fallen: 4 + (slot === 3 ? 1 : 0), elk: L.elk ? 1 : 0, road: made.road, daily: day, used: made.used };
      LAY.strew(st); st.things = st.things.filter(function (t) { return t[1] === 'hay' || fair(st.road, t[0]); }); var hard = st.things.filter(function (t) { return t[1] !== 'hay'; }).length; if (st.falls.length < 3 || hard < 7) continue;
      break;
    }
    st.about = r.pick(ABOUT[r.pick(L.must)]); st.calm = L.calm || 0.89; st.crumble = Math.round(pace(st.road, st.on) * (L.rough || 0.58) * 2) / 2;
    return LAY.posts(st);
  }

  var kept = {};
  function circuit(day, rolls) {
    var n = count(day); if (n !== n) return null; if (!rolls && kept[day]) return kept[day];
    var from = n - count('2027-01-01'), list = lands(from + 7000), how = rolls || ROLLS[day] || '0000';
    var stages = list.map(function (land, i) { var k = (from + 7000) * 4 + i, phrase = PHRASES[k * 47 % PHRASES.length], nouns = LANDS[land].nouns; return stage(day, i, land, phrase + ' ' + nouns[(Math.floor(k / 4) + Math.floor(k / PHRASES.length)) % nouns.length], parseInt(how[i], 36)); });
    var c = { id: 'day-' + day, date: day, daily: true, stages: stages }; if (!rolls) kept = {}, kept[day] = c; return c;
  }
  return { FIRST: FIRST, CHECKED: CHECKED, ROLLS: ROLLS, LANDS: LANDS, SECTIONS: SECTIONS, today: today, count: count, date: date, real: real, circuit: circuit, pace: pace, dice: dice };
})();
