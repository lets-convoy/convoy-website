// The end screen's Share buttons, adapted from Hold the Pass: an emoji recap and a picture.
// A map shared later on, while it grows, is { grown, time, map }. A run is { time, flags, map, done, record, marks }, where marks holds { name, time, par } for each stage, in seconds.
window.SUPPLY_SHARE = (function () {
  'use strict';
  var SITE = 'letsconvoy.dev';
  // A stage done in its good time is green, and up to twice that is yellow, then orange.
  function level(m) { var k = m.time / m.par; return k <= 1 ? 3 : k <= 1.5 ? 2 : k <= 2.2 ? 1 : 0; }
  var EMOJI = ['🟥', '🟧', '🟨', '🟩'], COLORS = ['#A3352A', '#C9702F', '#E0A23A', '#6F9A5B'];
  function clock(n) { n = Math.round(n); var h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, s = n % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }

  function text(run) {
    if (run.grown) return 'Supply Line 🚚 ' + run.map + '\n🏗️ ' + run.grown + ' built and still growing\nhttps://' + SITE + '/games/supply-line/';
    return 'Supply Line 🚚 ' + clock(run.time) + (run.record ? ' 🏆' : '') + '\n' + run.map + ': ' + run.done + ' ' + '🚩'.repeat(run.flags) + '\n' +
      run.marks.map(function (m) { return EMOJI[level(m)]; }).join('') + '\nhttps://' + SITE + '/games/supply-line/';
  }

  // The region as it stood, `box` being where it is on the canvas, over a band with the result.
  function picture(scene, box, run) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), W = 1200, H = 675, band = 185, top = H - band;
    c.width = W; c.height = H;
    var w = Math.max(box.w, box.h * W / top), h = w * top / W, k = Math.min(1, scene.width / w, scene.height / h);
    w *= k; h *= k;
    x.drawImage(scene, Math.max(0, Math.min(scene.width - w, box.x + box.w / 2 - w / 2)), Math.max(0, Math.min(scene.height - h, box.y + box.h / 2 - h / 2)), w, h, 0, 0, W, top);
    x.fillStyle = '#22333F'; x.fillRect(0, top, W, band);
    x.fillStyle = '#C98529'; x.fillRect(0, top, W, 8);
    function write(string, size, weight, color, left, y, room) {
      do { x.font = weight + ' ' + size + 'px Rokkitt, Rockwell, serif'; size -= 2; } while (x.measureText(string).width > room && size > 18);
      x.fillStyle = color; x.fillText(string, left, y);
    }
    write(run.grown ? run.grown + ' built' : clock(run.time), 96, 800, '#FBF6EA', 46, top + 100, 370);
    write(run.grown ? 'in ' + clock(run.time) : run.record ? 'New best time' : 'Time', 32, 500, '#F3E6CB', 48, top + 146, 340);
    write('Supply Line', 46, 800, '#E0A23A', 440, top + 62, 400);
    write(run.map + ', ' + (run.grown ? 'still growing' : run.done), 32, 500, '#FBF6EA', 440, top + 102, 712);
    if (!run.grown) for (var i = 0; i < 3; i++) { x.fillStyle = '#8FA3AB'; x.fillRect(440 + i * 44, top + 122, 4, 40); x.fillStyle = i < run.flags ? '#C9602B' : '#3C5361'; x.beginPath(); x.moveTo(444 + i * 44, top + 122); x.lineTo(472 + i * 44, top + 132); x.lineTo(444 + i * 44, top + 142); x.fill(); }
    (run.marks || []).forEach(function (m, i) { x.fillStyle = COLORS[level(m)]; x.fillRect(600 + i * 34, top + 126, 28, 28); });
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
    a.href = URL.createObjectURL(blob); a.download = 'supply-line.png'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  // True if the phone's share sheet took it, or was closed.
  function sheet(data) {
    return navigator.share(data).then(function () { return true; }, function (e) { return e.name === 'AbortError'; });
  }

  return {
    text: text, clock: clock, picture: picture,
    // Each answers with what to tell the player, or nothing if the share sheet handled it.
    shareText: function (run, phone) {
      function copy() { return copyText(text(run)).then(function () { return 'Copied!'; }); }
      return phone && navigator.share ? sheet({ text: text(run) }).then(function (ok) { return ok ? '' : copy(); }) : copy();
    },
    sharePicture: function (blob, run, phone) {
      var file = new File([blob], 'supply-line.png', { type: 'image/png' });
      function copy() {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(blob); return 'Saved!'; }
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { return 'Copied!'; }, function () { save(blob); return 'Saved!'; });
      }
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) return sheet({ files: [file], text: text(run) }).then(function (ok) { return ok ? '' : copy(); });
      return Promise.resolve(copy());
    }
  };
})();
