// Going from one stage straight on to the next. joined.js makes the road between them, draw.js builds the land a little at a time, and this
// decides when. game.js asks it to work a little every frame:
//   T.from(road)          a new place has been drawn from nothing, along this road
//   T.plan(A, B, race, town, then)  what comes after this stage. race(): B's race, waiting to start. town: B ends in a village.
//                        then: the stage after B, if the road leads on again
//   T.soon(s)             true once it's worth starting: someone nears the finish, or the last person has fallen
//   T.work(ms)            some more building
//   T.ready(which)        whether the road between ('link') or the next stage ('next') is built
//   T.on(which)           everyone moves on to it, and anything unfinished is built at once
//   T.card(what)          the small card with how the last stage went, or nothing to put it away
window.HOT_TRIP = function (D, card) {
  'use strict';
  var ROAD = window.CONVOY_ROAD, JOINED = window.HOT_JOINED, NEAR = 900, drawn = null, going = null, wanted = null, T = { J: null, next: null };
  T.can = function (a, b) { return !!JOINED && JOINED.can(a, b); };
  T.from = function (road) { drawn = road; T.J = T.next = going = wanted = null; };
  T.plan = function (A, B, race, town, then) {
    if (wanted && wanted.a === A && wanted.b === B) return; wanted = { a: A, b: B, town: town, then: then }; T.J = null; T.next = race(); going = JOINED.making(A, drawn || ROAD.build(A), B);
  };
  T.soon = function (s) {
    var people = s.trucks.filter(function (t) { return t.driver >= 0; }), r = s.road; if (!people.length) people = s.trucks;
    return people.every(function (t) { return t.home || t.out; }) || people.some(function (t) { return !t.out && t.s > Math.max(r.start + 350, r.finish - NEAR); });
  };
  T.work = function (ms) {
    if (!wanted) return; var end = performance.now() + ms, step;
    while (going) { step = going.next(); if (step.done) { going = null; T.J = step.value; D.prepare(T.J, T.next, wanted.town, wanted.then); } if (performance.now() >= end) return; }
    D.work(Math.max(1, end - performance.now()));
  };
  T.ready = function (which) { return !!T.J && D.joined(which); };
  T.on = function (which) {
    while (going) T.work(50); D.onto(which, which === 'link' ? T.J.near : -T.J.far);
    if (which === 'next') { drawn = T.J.next; T.J = T.next = wanted = null; }
  };
  T.card = function (o) { card.hidden = !o; if (!o) return; ['b', 'span', 'em'].forEach(function (k, i) { var e = card.querySelector(k), words = [o.head, o.note, o.next][i] || ''; if (e.textContent !== words) e.textContent = words; e.hidden = !words; }); card.querySelector('button').hidden = !o.skip; };
  return T;
};
