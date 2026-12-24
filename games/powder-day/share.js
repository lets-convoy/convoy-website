// The end screen's Share button: a short recap that gives nothing away.
window.POWDER_SHARE = (function () {
  'use strict';
  var MEDALS = ['🥇', '🥈', '🥉', '⛷️', '⛷️'];
  // rows: [{ name, points, mine }], best first. stats: { tricks, crashes, caught }
  function text(rows, stats) {
    var place = rows.map(function (r) { return !!r.mine; }).indexOf(true), me = rows[place] || rows[0];
    var bar = function (n, icon) { return n ? new Array(Math.min(8, n) + 1).join(icon) + (n > 8 ? '+' : '') : '➖'; };
    return ['Powder Day ' + MEDALS[place < 0 ? 0 : place] + ' ' + me.points.toLocaleString() + ' points',
      '🌀 ' + bar(stats.tricks, '✨'), '💥 ' + bar(stats.crashes, '❄️'), '🐻 ' + bar(stats.caught, '🐾'),
      /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname) ? location.origin + location.pathname : 'letsconvoy.dev'].join('\n');
  }
  function send(words, button) {
    var phone = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    function done(label) { button.textContent = label; setTimeout(function () { button.textContent = 'Share'; }, 2000); }
    function copy() { if (!navigator.clipboard) { done('Can’t copy here'); return; } navigator.clipboard.writeText(words).then(function () { done('Copied!'); }, function () { done('Can’t copy here'); }); }
    if (phone && navigator.share) navigator.share({ text: words }).catch(function (e) { if (e.name !== 'AbortError') copy(); });
    else copy();
  }
  return { text: text, send: send };
})();
