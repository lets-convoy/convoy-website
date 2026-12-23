// The end screen's Share buttons: a short emoji recap to paste anywhere, and a picture of the run.
// A run is { score, level, name, place, start, record, marks }, where marks holds the trucks left
// at each finish line, and 0 for the level it ended on.
window.CONVOY_SHARE = (function () {
  'use strict';
  var SITE = 'letsconvoy.dev';
  var EMOJI = ['💥', '🟧', '🟨', '🟩'], COLORS = ['#A3352A', '#C9702F', '#E0A23A', '#6F9A5B'];

  function text(run) {
    var rows = [], line = run.marks.slice(-50).map(function (n) { return EMOJI[n]; });
    while (line.length) rows.push(line.splice(0, 10).join(''));
    return 'Convoy 🚙🚙🚙 ' + run.score.toLocaleString() + (run.record ? ' 🏆' : '') +
      '\nLevel ' + run.level + ': ' + run.name + '\n' + rows.join('\n') + '\nhttps://' + SITE + '/games/convoy/';
  }

  // The scene as it stood, `middle` being the road's height in it from 0 to 1, over a band with the result.
  function picture(scene, middle, run) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), W = 1200, H = 675, band = 235, top = H - band;
    c.width = W; c.height = H;
    var w = scene.width, h = w * top / W;
    if (h > scene.height) { h = scene.height; w = h * W / top; }
    x.drawImage(scene, (scene.width - w) * 0.35, Math.max(0, Math.min(scene.height - h, scene.height * middle - h * 0.6)), w, h, 0, 0, W, top);
    x.fillStyle = '#22333F'; x.fillRect(0, top, W, band);
    x.fillStyle = '#C98529'; x.fillRect(0, top, W, 8);

    function write(string, size, weight, color, left, y, room) {
      do { x.font = weight + ' ' + size + 'px Rokkitt, Rockwell, serif'; size -= 2; } while (x.measureText(string).width > room && size > 18);
      x.fillStyle = color; x.fillText(string, left, y);
    }
    write('Convoy', 40, 800, '#E0A23A', 48, top + 62, 300);
    write(run.score.toLocaleString(), 104, 800, '#FBF6EA', 46, top + 152, 370);
    write(run.record ? 'New high score' : 'Score', 32, 500, '#F3E6CB', 48, top + 198, 340);
    write('Level ' + run.level + ': ' + run.name, 48, 800, '#FBF6EA', 440, top + 66, 712);
    write(run.place || 'On the road', 30, 500, '#F3E6CB', 440, top + 104, 712);
    var marks = run.marks.slice(-50), size = marks.length > 25 ? 22 : 24;
    marks.forEach(function (n, i) { x.fillStyle = COLORS[n]; x.beginPath(); x.rect(440 + i % 25 * 28.6, top + 128 + Math.floor(i / 25) * 28, size, size); x.fill(); });
    x.textAlign = 'right';
    write(SITE, 30, 700, '#E0A23A', W - 48, top + 212, 400);
    return new Promise(function (done, fail) { c.toBlob(function (blob) { if (blob) done(blob); else fail(new Error('No picture')); }, 'image/png'); });
  }

  function copyText(string) {
    // The old way, for places that block the clipboard API.
    function old() {
      var box = document.createElement('textarea'), focused = document.activeElement;
      box.value = string; box.style.cssText = 'position:fixed;top:0;opacity:0';
      // Inside the game, because the rest of the page is inert.
      document.getElementById('game').appendChild(box); box.select();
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
    a.href = URL.createObjectURL(blob); a.download = 'convoy.png'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  // True if the phone's share sheet took it, or was closed.
  function sheet(data) {
    return navigator.share(data).then(function () { return true; }, function (e) { return e.name === 'AbortError'; });
  }

  return {
    text: text, picture: picture,
    // Each answers with what to tell the player, or nothing if the share sheet handled it.
    shareText: function (run, phone) {
      function copy() { return copyText(text(run)).then(function () { return 'Copied!'; }); }
      return phone && navigator.share ? sheet({ text: text(run) }).then(function (ok) { return ok ? '' : copy(); }) : copy();
    },
    sharePicture: function (blob, run, phone) {
      var file = new File([blob], 'convoy.png', { type: 'image/png' });
      function copy() {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(blob); return 'Saved!'; }
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { return 'Copied!'; }, function () { save(blob); return 'Saved!'; });
      }
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) return sheet({ files: [file], text: text(run) }).then(function (ok) { return ok ? '' : copy(); });
      return Promise.resolve(copy());
    }
  };
})();
