// Races every stage of the campaign, and checks that it gets harder from leg to leg: node games/no-way-back/tests/campaign.js [ids or legs to do, such as poison or 3]
'use strict';
var R = require('./race.js'), path = require('path'); require(path.join(__dirname, '../campaign.js'));
var C = window.HOT_CAMPAIGN, only = process.argv.slice(2), bad = 0;
// Where the average player should come out of five, on their first try, in each leg
var WANT = [[1, 2.6], [1.3, 3.2], [2, 3.7], [2.4, 4.1], [2.8, 4.5]];
function check(ok, what) { if (!ok) { bad++; console.log('FAIL ' + what); } }

var all = [].concat.apply([], C.legs.map(function (l) { return l.stages; })), known = window.HOT_STAGES.map(function (s) { return s.id; }), looks = {};
check(all.length === C.stages.length && all.every(function (id, i) { return all.indexOf(id) === i && C.stages.some(function (s) { return s.id === id; }); }), 'every stage is in one leg');
C.stages.forEach(function (st) {
  check(known.indexOf(st.id) < 0, st.id + ' has an id of its own'); check(st.falls.length >= 3, st.id + ' has only ' + st.falls.length + ' falls'); looks[st.look] = 1;
  var r = window.CONVOY_ROAD.build(st), worn = 0, i; for (i = 0; i < r.n; i++) if (r.face[i] || r.on[i] !== (st.on || 'gravel')) worn++;
  check(worn / r.n > 0.2, st.id + ' is nearly all plain road');
});
check(Object.keys(looks).length >= 10, 'the scenery varies');
C.legs.forEach(function (leg, l) {
  leg.stages.forEach(function (id, k) {
    if (only.length && only.indexOf(String(l + 1)) < 0 && only.indexOf(id.slice(5)) < 0) return;
    var st = C.stages.filter(function (s) { return s.id === id; })[0]; R.want = WANT[l]; R.easy = l === 0; R.mountains(st); R.stage(st, l * 4 + k);
  });
});
bad += R.failed.length; if (R.failed.length) console.log('\n' + R.failed.join('\n'));
console.log(bad ? '\n' + bad + ' problems' : '\nAll good'); process.exitCode = bad ? 1 : 0;
