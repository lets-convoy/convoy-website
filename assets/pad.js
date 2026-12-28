// Game controllers, for any page. Reads them every frame and moves the focus between a page's buttons.
//   CONVOY_PAD.start({
//     choices: function () {},       // the buttons and links to move between right now, or null while driving
//     first: function () {},         // where the focus starts
//     press: function (button, pad) {}, // a button went down, on the controller with that index. Return true if it was used. Otherwise A presses the focused choice
//     change: function () {},        // the player picked up a controller, or put it down
//     lost: function () {}           // the controller was unplugged
//   })
// CONVOY_PAD.stick is the left stick or arrow pad: x and y from -1 to 1. CONVOY_PAD.down(button) says if a button is held.
// CONVOY_PAD.shake(strong, weak, ms) rumbles the controller that was used last.
// With a player on each controller, CONVOY_PAD.sticks[pad] is each one's own stick, and CONVOY_PAD.name(button) is what theirs calls a button.
// Words that name a button are written <kbd data-pad="0"></kbd> inside something with the class "pad", which only shows while a controller is in use.
window.CONVOY_PAD = (function () {
  'use strict';
  // Buttons 0 to 3 are named by where they sit: bottom, right, left, top. 8 and 9 are the small middle ones.
  var NAMES = {
    xbox: { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 7: 'RT', 8: 'View', 9: 'Menu' },
    sony: { 0: '✕', 1: '○', 2: '□', 3: '△', 7: 'R2', 8: 'Create', 9: 'Options' },
    nintendo: { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 7: 'ZR', 8: '−', 9: '+' }
  };
  var page = null, kind = '', held = {}, way = '', again = Infinity, last = 0, born = performance.now(), latest = 0;
  var stick = { x: 0, y: 0 }, sticks = {};
  // Worn sticks don't rest at zero, so the middle does nothing.
  function eased(x, y) { var far = Math.hypot(x, y), n = Math.min(1, Math.max(0, far - 0.2) / 0.7); return far ? { x: x / far * n, y: y / far * n } : { x: 0, y: 0 }; }
  // The volume window (music.js) and the high score window (scores.js) take over while they're open.
  function scores() { return window.CONVOY_MUSIC && window.CONVOY_MUSIC.choices() || (window.CONVOY_SCORES ? window.CONVOY_SCORES.choices() : null); }
  function choices() { return scores() || page.choices(); }
  function first() { return (scores() || [])[0] || page.first(); }

  function brand(id) { return /054c|sony|playstation|dualsh|dualsen|^wireless controller/i.test(id) ? 'sony' : /057e|nintendo|joy-?con|switch/i.test(id) ? 'nintendo' : 'xbox'; }
  function label() {
    if (kind) [].forEach.call(document.querySelectorAll('[data-pad]'), function (el) { el.textContent = NAMES[kind][el.dataset.pad]; });
  }
  // The words on screen follow whatever was touched last.
  function using(now) {
    if (kind === now) return;
    kind = now;
    document.documentElement.classList.toggle('using-pad', !!kind);
    label();
    if (page.change) page.change();
  }

  function read(now) {
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0, list = [], pressed = [], x = 0, y = 0, far = 0;
    last = now;
    requestAnimationFrame(read);
    if (document.hasFocus()) try { list = [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) {}
    var seen = {};
    for (var k in sticks) delete sticks[k];
    list.forEach(function (p) {
      var was = held[p.index], down = seen[p.index] = {};
      // The press that opened this page may still be held. It has already done its job.
      var fresh = was || performance.now() - born > 500;
      p.buttons.forEach(function (b, i) {
        down[i] = b.pressed || b.value > 0.5;
        if (down[i] && fresh && !(was && was[i])) { using(brand(p.id)); latest = p.index; pressed.push([i, p.index]); }
      });
      var ax = (down[15] ? 1 : 0) - (down[14] ? 1 : 0), ay = (down[13] ? 1 : 0) - (down[12] ? 1 : 0);
      if (!ax && !ay) { ax = p.axes[0] || 0; ay = p.axes[1] || 0; }
      var l = Math.hypot(ax, ay);
      sticks[p.index] = eased(ax, ay);
      if (l > far) { far = l; x = ax; y = ay; }
      if (l > 0.5) { using(brand(p.id)); latest = p.index; }
    });
    if (list.length || document.hasFocus()) held = seen;
    var both = eased(x, y);
    stick.x = both.x; stick.y = both.y;

    pressed.forEach(function (one) {
      var i = one[0];
      if (window.CONVOY_MUSIC && window.CONVOY_MUSIC.pad(i)) return;
      if (window.CONVOY_SCORES && window.CONVOY_SCORES.pad(i)) return;
      if (page.press && page.press(i, one[1])) return;
      var all = page.choices();
      if (i || !all) return;
      var on = all.indexOf(document.activeElement) < 0 ? page.first() : document.activeElement;
      if (on) on.click();
    });
    var to = far < 0.6 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up', turned = to !== way;
    way = to;
    if (!to || !choices()) again = Infinity; // Steering when a panel opens doesn't move its choice.
    else if (turned) { again = 0.4; choose(to); }
    else if ((again -= dt) <= 0) { again = 0.15; choose(to); }
  }

  // The nearest choice in that direction.
  function choose(to) {
    if (window.CONVOY_MUSIC && window.CONVOY_MUSIC.move(to)) return;
    var all = choices(), from = document.activeElement, best = null, least = Infinity, side = to === 'left' || to === 'right', sign = to === 'right' || to === 'down' ? 1 : -1;
    if (all.indexOf(from) < 0) best = first();
    else {
      var a = from.getBoundingClientRect();
      all.forEach(function (el) {
        var b = el.getBoundingClientRect();
        if (el === from || !b.width) return;
        var dx = (b.left + b.right - a.left - a.right) / 2, dy = (b.top + b.bottom - a.top - a.bottom) / 2;
        var on = (side ? dx : dy) * sign, off = Math.abs(side ? dy : dx), cost = on + off * (side ? 3 : 0.3);
        if (on > 8 && (!side || off < on * 2) && cost < least) { least = cost; best = el; }
      });
    }
    if (best) best.focus();
  }

  return {
    stick: stick,
    sticks: sticks,
    name: function (i) { return NAMES[kind || 'xbox'][i]; },
    label: label,
    using: function () { return !!kind; },
    down: function (i) { return Object.keys(held).some(function (n) { return held[n][i]; }); },
    // Shakes the controller in use: strong is the slow heavy side, weak the quick light one, both from 0 to 1. Not every controller or browser can.
    shake: function (strong, weak, ms) {
      if (!kind || document.hidden) return;
      try { [].forEach.call(navigator.getGamepads(), function (p) { if (!p || !p.connected || p.index !== latest || !p.vibrationActuator) return; var done = p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); if (done && done.catch) done.catch(function () {}); }); } catch (e) {}
    },
    start: function (p) {
      page = p;
      window.addEventListener('gamepaddisconnected', function () { if (kind && page.lost) page.lost(); });
      window.addEventListener('pointerdown', function () { using(''); }, true);
      window.addEventListener('keydown', function () { using(''); }, true);
      requestAnimationFrame(read);
    }
  };
})();
