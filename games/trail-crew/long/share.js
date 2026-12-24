// The end screen's Share buttons, adapted from ../hold-the-pass/share.js: a few lines to paste, and a picture.
// A run is { time, earned, photos, trips, tows, crew, map }, where map is a canvas with the finished trails.
window.CREW_SHARE = (function () {
  'use strict';
  var SITE = 'letsconvoy.dev';
  function clock(s) { var m = Math.max(1, Math.round(s / 60)), h = Math.floor(m / 60); return (h ? h + ' h ' : '') + (m % 60) + ' min'; }
  function dollars(c) { return '$' + Math.floor(c / 100).toLocaleString('en-US'); }

  function text(run) {
    return 'Trail Crew 🪵🪨\nEvery trail open in ' + clock(run.time) + (run.crew > 1 ? ' with a crew of ' + run.crew : '') + '\n' + new Array(9).join('x').split('').map(function (_, i) { return i < run.photos ? '🏕️' : '⬜'; }).join('') +
      '\n💰 ' + dollars(run.earned) + ' 🚚 ' + run.trips + (run.trips === 1 ? ' load' : ' loads') + ' 🪝 ' + run.tows + (run.tows === 1 ? ' tow' : ' tows') + '\nhttps://' + SITE + '/games/trail-crew/long/';
  }

  // The finished map beside the numbers.
  function picture(run) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), W = 1200, H = 675;
    c.width = W; c.height = H;
    x.fillStyle = '#22333F'; x.fillRect(0, 0, W, H);
    x.drawImage(run.map, 0, 0, H, H); x.fillStyle = '#C98529'; x.fillRect(H, 0, 8, H);
    function write(string, size, weight, color, y) {
      do { x.font = weight + ' ' + size + 'px Rokkitt, Rockwell, serif'; size -= 2; } while (x.measureText(string).width > W - H - 90 && size > 18);
      x.fillStyle = color; x.fillText(string, H + 50, y);
    }
    write('Trail Crew', 88, 800, '#E0A23A', 130); write('Every trail open', 46, 700, '#FBF6EA', 196);
    write(clock(run.time) + (run.crew > 1 ? ', crew of ' + run.crew : ''), 60, 800, '#FBF6EA', 310);
    write(dollars(run.earned) + ' earned', 38, 500, '#F3E6CB', 380); write(run.trips + (run.trips === 1 ? ' load' : ' loads') + ' hauled, ' + run.tows + (run.tows === 1 ? ' tow' : ' tows'), 38, 500, '#F3E6CB', 432); write(run.photos + ' of 8 campgrounds', 38, 500, '#F3E6CB', 484);
    write(SITE, 34, 700, '#E0A23A', 620);
    return new Promise(function (done, fail) { c.toBlob(function (blob) { if (blob) done(blob); else fail(new Error('No picture')); }, 'image/png'); });
  }

  function copyText(string) {
    // The old way, for places that block the clipboard API.
    function old() {
      var box = document.createElement('textarea'), focused = document.activeElement;
      box.value = string; box.style.cssText = 'position:fixed;top:0;opacity:0';
      // Inside the game, because the rest of the page is inert.
      document.getElementById('panel').appendChild(box); box.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      box.remove();
      if (focused) focused.focus();
      if (!ok) throw new Error('Could not copy');
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) return new Promise(function (done) { old(); done(); });
    return navigator.clipboard.writeText(string).catch(old);
  }
  function save(blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'trail-crew.png'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  // True if the phone's share sheet took it, or was closed.
  function sheet(data) {
    return navigator.share(data).then(function () { return true; }, function (e) { return e.name === 'AbortError'; });
  }

  return {
    text: text, picture: picture, clock: clock, copy: copyText,
    // Each answers with what to tell the player, or nothing if the share sheet handled it.
    shareText: function (run, phone) {
      function copy() { return copyText(text(run)).then(function () { return 'Copied!'; }); }
      return phone && navigator.share ? sheet({ text: text(run) }).then(function (ok) { return ok ? '' : copy(); }) : copy();
    },
    sharePicture: function (blob, run, phone) {
      var file = new File([blob], 'trail-crew.png', { type: 'image/png' });
      function copy() {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(blob); return 'Saved!'; }
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { return 'Copied!'; }, function () { save(blob); return 'Saved!'; });
      }
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) return sheet({ files: [file], text: text(run) }).then(function (ok) { return ok ? '' : copy(); });
      return Promise.resolve(copy());
    }
  };
})();
