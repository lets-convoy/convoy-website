// Checks that pick.js picks what it should: node assets/tests/pick-check.js
'use strict';
const { pick, matters } = require('./pick.js');
let bad = 0; const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); };
const line = (text, added) => ({ at: 1, text, added });
const names = (file, text, release) => pick(new Map([[file, [line(text || 'x = 1;', true)]]]), release).list.map(t => (t.game ? t.game + ': ' : '') + t.name);
const some = (list, re) => list.some(n => re.test(n));

check(!matters('README.md', [line('words', true)]), 'words need no tests');
check(!matters('games/convoy/index.html', [line('<script src="a.js?v=1"></script>'), line('<script src="a.js?v=2"></script>', true)]), 'nor does a new ?v= number');
check(!matters('games/convoy/game.js', [line('  // why', true)]), 'nor a comment');
check(matters('games/convoy/game.js', [line('  go();', true)]), 'code does');

let l = names('games/no-way-back/style.css');
check(some(l, /campaign-screens/) && some(l, /today$/) && some(l, /play phone/), 'a menu change checks the screens');
check(!some(l, /drive|campaign [a-z]|online|trip|play wide|scores/), '... and no races');
check(some(names('games/no-way-back/style.css', '', true), /play wide/), '... until release, when it checks every size');
check(!some(names('games/no-way-back/style.css', '', true), /drive /), '... but never the rules, which it can’t reach');
l = names('games/no-way-back/sim.js');
check(some(l, /drive /) && some(l, /campaign /), 'a rules change races the stages');
check(some(names('games/no-way-back/crew.js'), /: online$/), 'an online change races online');
check(!some(names('games/no-way-back/crew.js'), /drive /), '... without the stage races');
check(names('games/switchback/draw.js').join() === 'switchback: play', 'a flat game’s drawing runs only its own screens');
l = names('assets/together.js');
check(some(l, /^group$/) && some(l, /camp-kitchen: online/) && !some(l, /no-way-back|winch-out/), 'a shared file is tried on one game');
check(some(names('assets/together.js', '', true), /winch-out: online/), '... and on every one before release');
check(pick(new Map([['games/rockfall/draw.js', [line('x', true)]]]), false).list.every(t => !t.web || t.gpu), '3D games ask for a graphics card');

console.log(bad ? bad + ' wrong' : 'all fine'); process.exit(bad ? 1 : 0);
