// The trails, from first to last. Each is built from left to right with a few simple pieces:
//   to(length, rise)    ground that eases up or down        slope(length, rise)  a straight grade
//   ledge(rise)         a rock step                          rock(width, height)  a boulder to climb over
//   mud(length, depth)  a mud hole                           tree(back)           something to winch to, `back` meters behind
//   rest()              where a convoy can gather (only the test driver uses it)
//   say(text, touch, pad, together)  a tip that shows when a truck gets here. In the controller's words, {0} is the name of
//                          button 0. `together` is for several people, who each have their own keys and truck
window.WINCH_TRAILS = (function () {
  'use strict';
  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }

  function build(trail) {
    var P = [[-6, 0]], x = 0, y = 0, seed = trail.name.length;
    var o = { mud: [], trees: [], rocks: [], ledges: [], rests: [], tips: [], pines: [] };
    function put(px, py) { x = px; y = py; P.push([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]); }
    var B = {
      to: function (length, rise) {
        var n = Math.max(2, Math.round(length / 0.7)), x0 = x, y0 = y, wild = trail.rough === undefined ? 0.03 : trail.rough;
        for (var i = 1; i <= n; i++) { var k = i / n; put(x0 + length * k, y0 + (rise || 0) * (k * k * (3 - 2 * k)) + (i < n ? (hash(seed++) - 0.5) * 2 * wild : 0)); }
        return B;
      },
      slope: function (length, rise) {
        var n = Math.max(1, Math.round(length / 1.4)), x0 = x, y0 = y;
        for (var i = 1; i <= n; i++) put(x0 + length * i / n, y0 + rise * i / n + (i < n ? (hash(seed++) - 0.5) * 0.05 : 0));
        return B;
      },
      ledge: function (rise) {
        var x0 = x, y0 = y, r = Math.abs(rise), up = rise > 0;
        if (up) { put(x0 + r * 0.38, y0 + r - 0.08); put(x0 + r * 0.38 + 0.12, y0 + r); } else { put(x0 + 0.12, y0 - 0.08); put(x0 + 0.12 + r * 0.38, y0 - r); }
        put(x + 0.8, y + 0.02);
        o.ledges.push({ x0: x0, y0: y0, x1: x, y1: y, up: up });
        return B;
      },
      rock: function (w, h) {
        var x0 = x, y0 = y, j = hash(seed++) * 0.12, list = [[0.1, 0.52], [0.3 + j, 0.94], [0.58 + j, 1], [0.88, 0.55]];
        list.forEach(function (p) { put(x0 + p[0] * w, y0 + p[1] * h); });
        put(x0 + w, y0);
        o.rocks.push([[x0, y0]].concat(list.map(function (p) { return [x0 + p[0] * w, y0 + p[1] * h]; }), [[x0 + w, y0]]));
        return B;
      },
      mud: function (length, depth) {
        var x0 = x, y0 = y, n = Math.round((length - 3) / 1);
        put(x0 + 0.5, y0 - depth * 0.3); put(x0 + 1.5, y0 - depth);
        for (var i = 1; i < n; i++) put(x0 + 1.5 + (length - 3) * i / n, y0 - depth + (hash(seed++) - 0.5) * 0.14);
        put(x0 + length - 1.5, y0 - depth); put(x0 + length - 0.5, y0 - depth * 0.3); put(x0 + length, y0);
        o.mud.push({ x0: x0, x1: x0 + length, y: y0 - 0.1 });
        return B;
      },
      tree: function (back) { o.trees.push({ x: x - (back || 0), eye: 1.5, size: 0.9 + hash(seed++) * 0.3 }); return B; },
      rest: function () { o.rests.push(x - 3); return B; },
      say: function (text, touch, pad, together) { o.tips.push({ x: x, text: text, touch: touch || text, pad: pad || text, together: together }); return B; }
    };
    trail.make(B);
    o.finish = x; o.sign = trail.name;
    B.to(24, -0.6); // Room for all three past the flag.
    P.push([x + 6, y]);
    o.points = P; o.end = x;
    var ground = new window.WINCH_SIM.Ground(P);
    o.trees.forEach(function (t) { t.y = ground.height(t.x); });
    // Trees further back, just for looks.
    for (var px = 3; px < x; px += 5 + hash(seed++) * 9) o.pines.push({ x: px, size: 0.6 + hash(seed++) * 0.5, back: hash(seed++) });
    Object.keys(trail).forEach(function (k) { o[k] = trail[k]; });
    if (!o.starts) o.starts = [15.5, 9.5, 3.4];
    return o;
  }

  // What each truck can do on its own, measured by tests/limits.js on dry ground:
  // a 0.75 m ledge or a 35° slope stops nobody, a 0.9 m ledge stops Ochre, a 1.1 to 1.6 m ledge or a 39° slope stops
  // everyone but Rust, and a 1.9 m ledge stops everyone. Trees go at least 6.5 m past a ledge, so a long truck gets all the way up.
  return [
    { id: 'ledge', view: 27.5, zoom: 21, pose: [35.5, 25.5, 19.5], name: 'First Ledge', note: 'Learn the ropes', look: 'alpine', par: 115, make: function (t) {
      t.say('Hold → to drive. Get all three trucks past the flag.', 'Hold Gas to drive. Get all three trucks past the flag.', 'Hold {7} to drive. Get all three trucks past the flag.', 'Get all three trucks past the flag. You’ll need each other.').to(19, 0.3).rock(1.6, 0.3).to(3, 0.2)
        .say('Too tall to drive up. Press Space to hook the cable to the tree, then hold ↑ and → together.', 'Too tall to drive up. Tap Hook to run the cable to the tree, then hold Reel in and Gas together.', 'Too tall to drive up. Press {0} to hook the cable to the tree, then push the stick up and hold {7}.', 'Too tall to drive up. Hook to the tree, then reel in and drive at once.').to(6, 0.5).ledge(1.9).to(6.4, 0.1).tree().to(5, 0.3)
        .say('Up! Now press 2 or 3 to bring up the other trucks.', 'Up! Now tap another truck’s button to bring it up.', 'Up! Now press {4} or {5} to bring up the other trucks.', 'Up! Now the others can hook to the truck on top. Whoever’s there can reel them in.').to(7, 0.4).rest()
        .to(7, 1.6).rock(1.8, 0.35).to(4, 0.3)
        .say('No tree here, but Rust can climb this. Then hook the others to the truck on top.').to(3, 0.1).ledge(1.2).to(17, 0.3).rest().to(5, -0.4);
    } },
    { id: 'mud', view: 25, zoom: 25, pose: [31.5, 25.2, 18.5], name: 'Mud Season', note: 'Grip is gone', look: 'forest', par: 200, make: function (t) {
      t.to(17, -0.4).say('Mud steals your grip. Take a run at it.').to(5, 0).mud(6.5, 0.45).to(17, 0.4).rest()
        .say('This one is deep. Get the cable out before you sink.').to(3, 0.1).mud(11, 0.85).to(2.4, 0.3).tree().to(16, 0.6).rest()
        .to(6, 1.5).rock(1.6, 0.35).to(4, -0.6).say('No tree here. Whoever gets across can pull the rest.').to(2, 0).mud(8, 0.75).to(2.5, 0.4).ledge(0.9).to(17, 0.2).rest().to(4, 0);
    } },
    { id: 'boulders', view: 22.6, zoom: 25, pose: [28.2, 22.6, 17], name: 'Boulder Garden', note: 'Slow is smooth', look: 'granite', par: 150, rough: 0.05, make: function (t) {
      t.to(18, 0.4).say('Ease over these. Let off if the nose climbs too high.').to(2, 0).rock(1.8, 0.45).to(0.8, 0).rock(2.2, 0.6).to(1.4, 0.1).rock(1.6, 0.4).rock(2, 0.55).to(16, 0.6).rest()
        .to(2, 0.2).rock(2.8, 1.25).to(1.2, 0).rock(1.8, 0.5).to(5, 0.4).tree().to(14, 0.8).rest()
        .slope(5, 2).rock(2, 0.5).to(1.2, 0.3).ledge(1).rock(1.7, 0.4).to(1.5, 0.2).ledge(1.4).to(6.8, 0.1).tree().to(14, 0.2).rest().to(4, -0.4);
    } },
    { id: 'drop', view: 35, zoom: 19, down: 75, pose: [44.5, 31.5, 25.5], name: 'The Drop', note: 'What goes up', look: 'redrock', par: 185, make: function (t) {
      t.to(17, 0.5).to(6, 2).say('Too steep to drive down. Hook to the tree behind you, then hold ↓ to let the cable out.', 'Too steep to drive down. Hook to the tree behind you, then hold Let out.', 'Too steep to drive down. Hook to the tree behind you with {0}, then hold the stick down to let the cable out.').to(6, 0.2).tree().to(5, 0)
        .slope(1, -0.6).slope(5.2, -7.2).to(2, -0.5).to(18, 0).rest()
        .rock(1.8, 0.45).to(4, 0.2).ledge(1.7).to(6.6, 0.1).tree().to(15, 0.2).rest()
        .to(6, 1.6).to(3, 0).tree().to(4, 0).slope(1, -0.7).slope(4, -5.8).to(2, -0.4).to(17, 0).rest().to(3, 0.1);
    } },
    { id: 'chain', view: 27, zoom: 19, pose: [36, 28, 18], name: 'Chain Gang', note: 'Pull together', look: 'dusk', par: 240, make: function (t) {
      t.to(18, 0.3).say('Only Rust can climb this one. Then hook the others to Rust from below.').to(5, 0.5).slope(8.2, 6.6).to(16, 0.3).rest()
        .say('An anchor can slide. If it does, hook it to a tree first.').to(3, 0).ledge(1.2).to(15.5, 0.3).rest().to(2.5, 0.1).tree().to(1.5, 0.1).slope(7.4, 5.9).to(16.5, 0.3).rest().tree(-2)
        .to(6, -1.6).mud(9, 0.8).to(2, 0.2).ledge(1.2).to(17, 0.3).rest().to(3, 0);
    } },
    { id: 'pass', view: 26.8, zoom: 22, pose: [34.5, 25.5, 19], name: 'Winter Pass', note: 'All of it, on snow', look: 'snow', par: 280, slick: 0.86, make: function (t) {
      t.to(18, 0.5).say('Snow is slick. Go easy, and get the cable out sooner.').to(2, 0).rock(1.8, 0.35).to(5, 1).ledge(1.3).to(6.6, 0.1).tree().to(14, 0.4).rest()
        .to(2, 0).mud(9, 0.8).to(2, 0.3).tree().to(16, 0.5).rest()
        .to(3, 0.5).slope(8, 6).to(5, 0.4).tree().to(14, 0.3).rest()
        .rock(2, 0.5).to(1.4, 0.2).rock(2.4, 0.8).to(4, 0.2).ledge(1.2).to(17, 0.3).rest()
        .to(3, 0).tree().to(4, 0).slope(1, -0.6).slope(5, -6).to(2, -0.4).to(17, 0).rest().to(3, 0);
    } }
  ].map(build);
})();
