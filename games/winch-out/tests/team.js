// Two and three people on every trail, without a page: node tests/team.js
// One script plays everyone's part, a truck at a time, so the longest waits here are the worst case:
// real players drive at the same time. The last run has a third player who never touches anything.
var L = require('./load.js'), S = L.SIM, path = require('path'), fs = require('fs'), bad = 0;
require('vm').runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'crew.js'), 'utf8'));
require('./bot.js');
var C = window.WINCH_CREW;

// A truck can't be taken from someone who is using it, or has only just stopped. After a long while still, the two swap.
var two = [C.seat(0), C.seat(1)];
function after(seconds) { C.still(two, seconds); return C.claim(two, 0, 1); }
if (after(C.AWAY - 1) || !after(2) || two[0].truck !== 1 || two[1].truck !== 0 || two[0].away) { console.log('FAIL swapping with someone away'); bad++; }

[[2, false], [3, false], [3, true]].forEach(function (run) {
  var players = run[0], idle = run[1];
  L.TRAILS.forEach(function (T) {
    var s = new S.Sim(T), bot = new window.WINCH_BOT(s), seats = [0, 1, 2].slice(0, players).map(function (i) { return C.seat(i, { last: 0, wait: 0 }); });
    var playing = idle ? seats.slice(0, -1) : seats, cables = s.cables.slice(), who = seats[0], swaps = 0, held = 0;
    s.team = seats;
    while (s.over !== 'won' && s.time < 900) {
      s.input = { gas: 0, reel: 0 };
      bot.think();
      var want = s.active, o = playing.filter(function (q) { return q.truck === want; })[0];
      var acts = s.input.gas || s.input.reel || s.cables.some(function (c, i) { return c !== cables[i]; });
      var input = s.input;
      seats.forEach(function (q) { q.input = { gas: 0, reel: 0 }; });
      if (!o) {
        // Whoever has waited longest moves over, once the truck is free or its driver has been away long enough.
        var next = playing.slice().sort(function (a, b) { return (a === who) - (b === who) || a.last - b.last; })[0];
        if (C.claim(seats, seats.indexOf(next), want)) { o = next; swaps++; }
        else if (acts) held += 1 / 60;
      }
      cables = s.cables.slice();
      if (o && acts) { who = o; o.input = { gas: input.gas, reel: input.reel }; o.last = s.time; C.touch(o); }
      playing.forEach(function (q) { q.wait = Math.max(q.wait, s.time - q.last); });
      C.still(seats, 1 / 60);
      s.step(); s.events.length = 0;
    }
    var ok = s.over === 'won';
    if (!ok) bad++;
    console.log((ok ? 'ok   ' : 'FAIL ') + players + (idle ? ' players, one idle, ' : ' players, ') + T.name + ': ' + s.time.toFixed(0) + ' s, longest waits ' +
      playing.map(function (q) { return q.wait.toFixed(0); }).join('/') + ' s, ' + swaps + ' truck changes' + (idle ? ', ' + held.toFixed(0) + ' s held up' : ''));
  });
});
process.exitCode = bad ? 1 : 0;
