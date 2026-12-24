// The end screen's Share buttons, adapted from the main game's share.js: an emoji recap and a picture.
// A run is { time, clean, record, name, left, count, marks }. time is written out, left is how many trucks made it, and
// marks has one number for each hairpin: 0 clean, 1 a wheel over the edge, 2 lost a truck.
window.SWITCHBACK_SHARE = (function () {
  'use strict';
  var SITE = 'letsconvoy.dev', EMOJI = ['🟩', '🟨', '🟥'], COLORS = ['#6F9A5B', '#E0A23A', '#A3352A'];

  function result(run) { return run.clean ? 'whole convoy down' : run.left ? run.left + ' of ' + run.count + ' trucks made it' : 'nobody made it'; }
  function text(run) {
    return 'Switchback 🛻 ' + (run.left ? run.time : '') + (run.record ? ' 🏆' : '') + '\n' + run.name + ': ' + result(run) +
      '\n' + run.marks.map(function (n) { return EMOJI[n]; }).join('') + '\nhttps://' + SITE + '/games/switchback/';
  }

  // The trucks where they ended up, painted by `paint(context, width, height)`, over a band with the result.
  function picture(paint, run) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), W = 1200, H = 675, band = 185, top = H - band;
    c.width = W; c.height = H;
    paint(x, W, top);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#22333F'; x.fillRect(0, top, W, band);
    x.fillStyle = '#C98529'; x.fillRect(0, top, W, 8);
    x.textAlign = 'left';
    function write(string, size, weight, color, left, y, room) {
      do { x.font = weight + ' ' + size + 'px Rokkitt, Rockwell, serif'; size -= 2; } while (x.measureText(string).width > room && size > 18);
      x.fillStyle = color; x.fillText(string, left, y);
    }
    write(run.left ? run.time : run.left + '/' + run.count, 96, 800, '#FBF6EA', 46, top + 100, 370);
    write(run.record ? 'New best time' : run.left ? 'Time' : 'Trucks', 32, 500, '#F3E6CB', 48, top + 146, 340);
    write('Switchback', 46, 800, '#E0A23A', 440, top + 62, 400);
    write(run.name + ', ' + result(run), 32, 500, '#FBF6EA', 440, top + 102, 712);
    run.marks.forEach(function (n, i) { x.fillStyle = COLORS[n]; x.fillRect(440 + i * 40, top + 124, 34, 26); });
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
    a.href = URL.createObjectURL(blob); a.download = 'switchback.png'; a.click();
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
      var file = new File([blob], 'switchback.png', { type: 'image/png' });
      function copy() {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(blob); return 'Saved!'; }
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { return 'Copied!'; }, function () { save(blob); return 'Saved!'; });
      }
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) return sheet({ files: [file], text: text(run) }).then(function (ok) { return ok ? '' : copy(); });
      return Promise.resolve(copy());
    }
  };
})();
