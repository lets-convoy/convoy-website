// The puzzles, in order. tools/check.js proves each can be solved, that `fewest` is right, and that it needs the rules in `needs`.
// Rows:  . ground   # rock   o boulder   ~ gap   % mud   C camp spot   j jeep   w wagon   p pickup
// ids are what gets saved, so don't change one once it is live.
(function (home) {
  'use strict';
  home.TRAIL_PUZZLES = [
    { id: 'first-camp', name: 'First Camp', look: 'pass', fewest: 4, needs: [], tip: 'Trucks keep driving until something stops them. Get all three to camp.', rows: ['C..jp', 'CC.##', '.....', '.....', 'w#...'] },
    { id: 'the-shelf', name: 'The Shelf', look: 'pass', fewest: 5, needs: [], tip: 'A truck parks in the first camp spot it reaches, and stays there.', rows: ['......', '......', '......', 'CCC###', '..p.jw'] },
    { id: 'side-door', name: 'Side Door', look: 'pass', fewest: 6, needs: [], tip: 'Trucks stop for each other too. Put one where the next needs it.', rows: ['.....', '.....', '....#', '####w', '..p.j', 'CCC##'] },
    { id: 'tight-start', name: 'Tight Start', look: 'pass', fewest: 8, needs: [], rows: ['......', 'CCC...', '...#..', '......', '.#w#..', '.#pj#.'] },
    { id: 'short-rope', name: 'Short Rope', look: 'pass', fewest: 4, needs: [], tip: 'The pickup tows the truck right behind it, wherever it goes.', rows: ['.....', '.....', '.....', 'CCC##', '..wpj'] },
    { id: 'long-haul', name: 'Long Haul', look: 'pass', fewest: 7, needs: [], rows: ['...jw', '..#p#', 'C....', 'C....', 'C.#.#'] },
    { id: 'bull-bar', name: 'Bull Bar', look: 'pass', fewest: 5, needs: ['push'], tip: 'Only the wagon pushes boulders, one at a time.', rows: ['.....', '.....', '.....', '.....', 'CCC#o', 'pow.j'] },
    { id: 'heavy-lifting', name: 'Heavy Lifting', look: 'pass', fewest: 8, needs: ['push'], rows: ['...##.', 'C..jpw', 'Co.###', 'C.#...', '......'] },
    { id: 'stone-garden', name: 'Stone Garden', look: 'pass', fewest: 10, needs: ['push'], rows: ['..o.o#', '.CC...', '#C....', '...p..', '#j#..#', '.w#...'] },

    { id: 'light-feet', name: 'Light Feet', look: 'mesa', fewest: 6, needs: ['jump'], tip: 'The jeep jumps a gap. The others stop at the edge.', rows: ['p#...', '.....', '.....', '..CCC', '.~.wj'] },
    { id: 'corner-cut', name: 'Corner Cut', look: 'mesa', fewest: 8, needs: ['jump'], rows: ['..~...', 'p.....', '......', '~..#..', '.C~j#.', 'CC.w~.'] },
    { id: 'dry-wash', name: 'Dry Wash', look: 'mesa', fewest: 11, needs: ['jump'], rows: ['.#..#..', '..~C...', '...CCw.', '.....#.', 'j~.~p#.'] },
    { id: 'plug-it', name: 'Plug It', look: 'mesa', fewest: 7, needs: ['push', 'fill'], tip: 'A boulder fills a gap. Then anyone can cross.', rows: ['.p..j', '#oCCC', '..#.~', '#....', '....o', '...#w', '....#'] },
    { id: 'road-crew', name: 'Road Crew', look: 'mesa', fewest: 9, needs: ['push', 'fill'], rows: ['p~.o.', '~#ow.', '...CC', '...C.', '...#j'] },
    { id: 'two-by-two', name: 'Two by Two', look: 'mesa', fewest: 12, needs: ['push', 'fill'], rows: ['.#j#.', '..~~C', '..ooC', '....C', 'pw.#.'] },
    { id: 'the-keyhole', name: 'The Keyhole', look: 'mesa', fewest: 10, needs: ['push', 'fill', 'jump'], rows: ['.o#jo', 'p....', '.....', '.~.~.', '#~..C', '.o.CC', '~w~..'] },
    { id: 'over-and-in', name: 'Over and In', look: 'mesa', fewest: 11, needs: ['push', 'fill', 'jump'], rows: ['...#~w', 'CC.j~.', 'C~..o.', '.o#.#.', '...##p', '.....#'] },
    { id: 'broken-bridge', name: 'Broken Bridge', look: 'mesa', fewest: 12, needs: ['push', 'fill', 'jump'], rows: ['..#.#.', 'CC.~..', '.C....', '~j#o#.', '.wp..o'] },

    { id: 'thaw', name: 'Thaw', look: 'winter', fewest: 6, needs: ['tow'], tip: 'Mud holds any truck that drives in. The pickup can tow one out, if it stays out itself.', rows: ['....Cp', '....C.', '....Cj', '.....%', '....#w'] },
    { id: 'soft-shoulder', name: 'Soft Shoulder', look: 'winter', fewest: 8, needs: ['tow'], rows: ['...#.', '..%j#', '..%.#', '...C.', '...C.', '%.pCw'] },
    { id: 'spring-melt', name: 'Spring Melt', look: 'winter', fewest: 10, needs: ['tow'], rows: ['..#..', '.C.%.', '.C...', '.Cp.%', '#.##.', 'jw...'] },
    { id: 'dry-patch', name: 'Dry Patch', look: 'winter', fewest: 10, needs: ['push', 'fill', 'tow'], tip: 'A boulder fills mud too.', rows: ['.%..o.', '.CC.j.', '#C...p', '....%.', '...##.', '..%w.%'] },
    { id: 'back-way', name: 'Back Way', look: 'winter', fewest: 12, needs: ['push', 'fill', 'tow'], rows: ['.%...', '....#', '#w#..', '..pj#', '#.Co.', '.CC%.'] },
    { id: 'high-camp', name: 'High Camp', look: 'winter', fewest: 12, needs: ['push', 'fill', 'jump', 'tow'], rows: ['..C..j', '.~CC.~', '#..p#.', '.%.#..', '.o....', 'w.%~..'] },
    { id: 'slow-going', name: 'Slow Going', look: 'winter', fewest: 14, needs: ['push', 'fill', 'jump', 'tow'], rows: ['.~.p.#', '.%~.#o', '..%%ow', '...C..', '...C..', '.j.C~.'] },
    { id: 'white-knuckles', name: 'White Knuckles', look: 'winter', fewest: 15, needs: ['push', 'fill', 'jump', 'tow'], rows: ['..wo#.', 'o%#...', '.j%...', '%p..%.', 'CC~...', '.C...#'] },
    { id: 'trail-boss', name: 'Trail Boss', look: 'winter', fewest: 16, needs: ['push', 'fill', 'jump', 'tow'], rows: ['p~%.wo', '.j~o..', '.~~.C~', '...%C.', 'o.~#C.'] }
  ];
})(typeof window === 'undefined' ? module.exports : window);
