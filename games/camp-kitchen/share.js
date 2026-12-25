// The end screen's Share button: an emoji recap, one square for each truck that came.
window.KITCHEN_SHARE = (function () {
  'use strict';
  // marks: 2 for a truck that got everything just right, 1 for fed, 0 for left hungry
  function rows(run) { var out = ''; run.marks.forEach(function (m, i) { if (i && i % 12 === 0) out += '\n'; out += ['⬛', '🟨', '🟩'][m]; }); return out; }
  function text(run) { return 'Camp Kitchen 🍳 ' + run.score.toLocaleString() + (run.record ? ' 🏆' : '') + '\n' + run.fed + ' of ' + run.total + ' trucks fed' + (run.crew > 1 ? ', ' + run.crew + ' cooks' : '') + '\n' + rows(run) + '\nhttps://letsconvoy.dev/games/camp-kitchen/'; }
  function copy(string) {
    function old() { var box = document.createElement('textarea'), was = document.activeElement; box.value = string; box.style.cssText = 'position:fixed;top:0;opacity:0'; document.getElementById('panel').appendChild(box); box.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} box.remove(); if (was) was.focus(); return ok ? Promise.resolve() : Promise.reject(); }
    return navigator.clipboard ? navigator.clipboard.writeText(string).catch(old) : old();
  }
  return { rows: rows, text: text, copy: copy };
})();
