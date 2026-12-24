// Checks rails, rocks and the computer skiers against the rules alone, with no page. node games/powder-day/tests/rules.js
var S = require('../sim.js'), B = require('../bots.js'), bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
// Skis from the top to y 100 past these pieces, hopping once at hopAt and turning to face spin, and says what happened.
function ski(pieces, x, hopAt, spin) {
  var run = new S.Run({ pieces: pieces }, [0]), s = run.skiers[0], hopped = false, seen = []; s.x = x;
  while (s.y < 100 && !run.over) {
    var jump = !hopped && s.y > hopAt; if (jump) hopped = true;
    run.step({ 0: { x: s.air && !seen.includes('grind') && s.spin < spin ? 1 : 0, y: 0, jump: jump } });
    run.events.splice(0).forEach(function (e) { seen.push(e.why || e.type); });
  }
  return seen;
}
var rail = [{ kind: 'rail', x: 0, y: 60 }], rocks = [{ kind: 'rocks', x: 0, y: 60 }];
check(ski(rail, 0, 50, 1.4).includes('grind'), 'landing sideways on a rail slides it');
check(ski(rail, 0, 50, 0).includes('Land rails sideways'), 'landing straight on one is a crash');
check(ski(rail, 1.3, 50, 1.4).includes('grind'), 'a near miss, sideways, still catches it');
check(!ski(rail, 1.3, 50, 0).some(function (w) { return /rail/i.test(w); }), 'landing straight beside one is fine');
check(ski(rail, 0, 999, 0).includes('grind'), 'skiing on at the ramp slides it too');
check([-1, 1].every(function (x) { return !ski(rocks, x, 54, 0).includes('Met a rock'); }), 'a hop clears rocks');
check([-1, 1].every(function (x) { return ski(rocks, x, 999, 0).includes('Met a rock'); }), 'not hopping doesn’t');

// Getting up from a crash, a skier faces downhill, whatever way they landed.
var up = new S.Run({ pieces: [] }, [0]), faller = up.skiers[0]; faller.spin = 1.6; up.crash(faller, 'test');
check(faller.spin === 0 && faller.a === 0, 'a sideways landing gets up facing downhill');

// Four computer skiers on many mountains: they get down, mostly upright, on their own lines.
var crashes = 0, runs = 0, slow = 0, close = 0, pairs = 0;
for (var n = 0; n < 60; n++) {
  var course = { pieces: B.fill([], B.hand(), B.seeded(n)) }, ids = [0, 1, 2, 3], run = new S.Run(course, ids), inputs = {}, at = ids.map(function () { return []; });
  var bots = ids.map(function (i) { return new B.Skier(['race', 'trick', 'mix', 'race'][i], 'normal', n * 7717 + i * 5); });
  while (!run.over) { ids.forEach(function (i) { inputs[i] = bots[i].step(run, run.skiers[i], S.STEP); at[i][Math.floor(run.skiers[i].y / 5)] = run.skiers[i].x; }); run.step(inputs); }
  run.skiers.forEach(function (s) { runs++; crashes += s.crashes; if (s.time > 60) slow++; });
  for (var y = 8; y < 80; y++) for (var a = 0; a < 3; a++) for (var b = a + 1; b < 4; b++) { pairs++; if (Math.abs(at[a][y] - at[b][y]) < 1.5) close++; }
}
check(!slow, 'every computer skier gets down');
check(crashes / runs < 0.35, 'they crash ' + (crashes / runs).toFixed(2) + ' times a run');
check(close / pairs < 0.18, 'two of them share a line ' + Math.round(close / pairs * 100) + '% of the time');
console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
