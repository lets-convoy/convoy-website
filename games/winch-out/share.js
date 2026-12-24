// The end screen's Share buttons, adapted from the main game's share.js: an emoji recap and a picture.
// A run is { score, time, rewinds, trail, record, quick, clean, marks }, where marks holds the best medals on every trail, 0 to 3.
window.WINCH_SHARE = (function () {
  'use strict';
  var SITE = 'letsconvoy.dev', EMOJI = ['⬜', '🟧', '🟨', '🟩'], COLORS = ['#66737C', '#C9702F', '#E0A23A', '#6F9A5B'];
  function clock(t) { t = Math.floor(t); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  function rewinds(run) { return run.rewinds ? run.rewinds + (run.rewinds > 1 ? ' rewinds' : ' rewind') : 'no rewinds'; }

  function text(run) {
    return 'Winch Out 🪝 ' + run.score.toLocaleString() + (run.record ? ' 🏆' : '') + '\n' + run.trail + ' in ' + clock(run.time) + ', ' + rewinds(run) +
      '\n' + run.marks.map(function (n) { return EMOJI[n]; }).join('') + '\nhttps://' + SITE + '/games/winch-out/';
  }

  // The trucks as they finished, over a band with the result.
  function picture(scene, run) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), W = 1200, H = 675, band = 185, top = H - band;
    c.width = W; c.height = H;
    x.drawImage(scene, 0, 0, W, top);
    x.fillStyle = '#22333F'; x.fillRect(0, top, W, band);
    x.fillStyle = '#C98529'; x.fillRect(0, top, W, 8);
    function write(string, size, weight, color, left, y, room) {
      do { x.font = weight + ' ' + size + 'px Rokkitt, Rockwell, serif'; size -= 2; } while (x.measureText(string).width > room && size > 18);
      x.fillStyle = color; x.fillText(string, left, y);
    }
    write(run.score.toLocaleString(), 96, 800, '#FBF6EA', 46, top + 100, 370);
    write(run.record ? 'New high score' : 'Score', 32, 500, '#F3E6CB', 48, top + 146, 340);
    write('Winch Out', 46, 800, '#E0A23A', 440, top + 62, 400);
    write(run.trail + ' in ' + clock(run.time) + ', ' + rewinds(run), 32, 500, '#FBF6EA', 440, top + 102, 712);
    run.marks.forEach(function (n, i) { x.fillStyle = COLORS[n]; x.fillRect(440 + i * 44, top + 124, 36, 26); });
    x.textAlign = 'right';
    write(SITE, 30, 700, '#E0A23A', W - 48, top + 60, 300);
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
    a.href = URL.createObjectURL(blob); a.download = 'winch-out.png'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  // True if the phone's share sheet took it, or was closed.
  function sheet(data) {
    return navigator.share(data).then(function () { return true; }, function (e) { return e.name === 'AbortError'; });
  }

  return {
    text: text, picture: picture, clock: clock,
    // Each answers with what to tell the player, or nothing if the share sheet handled it.
    shareText: function (run, phone) {
      function copy() { return copyText(text(run)).then(function () { return 'Copied!'; }); }
      return phone && navigator.share ? sheet({ text: text(run) }).then(function (ok) { return ok ? '' : copy(); }) : copy();
    },
    sharePicture: function (blob, run, phone) {
      var file = new File([blob], 'winch-out.png', { type: 'image/png' });
      function copy() {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(blob); return 'Saved!'; }
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { return 'Copied!'; }, function () { save(blob); return 'Saved!'; });
      }
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) return sheet({ files: [file], text: text(run) }).then(function (ok) { return ok ? '' : copy(); });
      return Promise.resolve(copy());
    }
  };
})();
