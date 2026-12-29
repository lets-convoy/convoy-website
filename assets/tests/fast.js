// Makes a page's time run faster, so a test needn't sit through a whole race. docs: "Fast tests" in docs/shared-files.md
//   await FAST.install(page)              before page.goto
//   await FAST.hurry([page, other], 5)    five times as fast, on every page at the same moment. Ten works too. 1 goes back to normal
// performance.now, Date, timers and animation frames all follow it. Sound, CSS and the network don't, so check those at normal speed.
'use strict';
function clock() {
  const real = performance.now.bind(performance), D = Date, frame = window.requestAnimationFrame.bind(window), set = window.setTimeout.bind(window), clear = window.clearTimeout.bind(window), wall = D.now() - real();
  let speed = 1, from = 0, base = 0, next = null, id = 1e6; const timers = new Map();
  function now() { const t = real(); if (next && t >= next.at) { base += (next.at - from) * speed; from = next.at; speed = next.speed; next = null; timers.forEach(arm); } return base + (t - from) * speed; }
  function arm(o) { clear(o.real); o.real = set(fire, Math.max(0, (o.due - now()) / speed), o); }
  function fire(o) {
    if (!timers.has(o.id)) return; const t = now(); if (t < o.due - 1) return arm(o);
    if (o.every === undefined) timers.delete(o.id); else { o.due = Math.max(o.due + o.every, t); arm(o); }
    o.f.apply(window, o.args);
  }
  function timer(f, ms, args, again) { if (typeof f !== 'function') f = function () {}; ms = Math.max(0, +ms || 0); const o = { id: ++id, f, args, due: now() + ms, every: again ? Math.max(4, ms) : undefined }; timers.set(o.id, o); arm(o); return o.id; }
  function stop(n) { const o = timers.get(n); if (o) { clear(o.real); timers.delete(n); } else clear(n); }
  window.setTimeout = function (f, ms) { return timer(f, ms, [].slice.call(arguments, 2), false); }; window.setInterval = function (f, ms) { return timer(f, ms, [].slice.call(arguments, 2), true); };
  window.clearTimeout = window.clearInterval = stop;
  performance.now = now;
  // Games count at most a tenth of a second a frame, so very fast would be cut short. Instead, a long frame is handed over as
  // several shorter ones, one after another: the game takes more steps, never longer ones
  const queue = new Map(); let asked = false, shown = 0;
  function flush() {
    asked = false; const end = now(), gap = shown ? end - shown : 0, n = speed > 1 ? Math.min(2 * Math.ceil(speed), Math.max(1, Math.ceil(gap / 90))) : 1; shown = end;
    let due = [];
    for (let i = 1; i <= n; i++) {
      due = [...queue.keys()];
      due.forEach(function (k) { const f = queue.get(k); if (!f) return; queue.delete(k); try { f(end - gap * (n - i) / n); } catch (e) { set(function () { throw e; }); } });
    }
  }
  window.requestAnimationFrame = function (f) { queue.set(++id, f); if (!asked) { asked = true; frame(flush); } return id; };
  window.cancelAnimationFrame = function (k) { queue.delete(k); };
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(wall + now()); } static now() { return Math.floor(wall + now()); } };
  window.hurry = function (k, at) { now(); next = { speed: k, at: at - wall }; set(now, Math.max(0, at - wall - real()) + 1); };
}
module.exports = {
  install: function (page) { return page.addInitScript(clock); },
  hurry: async function (pages, k) { const at = Date.now() + 250; await Promise.all(pages.map(function (p) { return p.evaluate(function (a) { window.hurry(a[0], a[1]); }, [k, at]); })); await new Promise(function (go) { setTimeout(go, 300); }); }
};
