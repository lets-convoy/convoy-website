// The end screen's Share buttons, adapted from the main game's share.js: an emoji recap and a picture.
// A run is { number, name, moves, fewest, hints, all, marks }, where marks has 2 for each puzzle solved in the fewest moves,
// 1 for one solved in more and 0 for one still to do. all is true on the end screen, which is about every puzzle.
window.TRAIL_SHARE = (function () {
  'use strict';
  var SITE = 'letsconvoy.dev', EMOJI = ['⬜', '🟧', '🟩'], COLORS = ['#3C5361', '#E0A23A', '#6F9A5B'];

  function count(run, least) { return run.marks.filter(function (m) { return m >= least; }).length; }
  function moves(n) { return n + (n === 1 ? ' move' : ' moves'); }
  function result(run) {
    if (run.all) return 'All ' + run.marks.length + ' solved, ' + count(run, 2) + ' in the fewest moves';
    return moves(run.moves) + (run.moves <= run.fewest ? ', the fewest there are' : ', fewest is ' + run.fewest) + (run.hints ? ' (' + run.hints + (run.hints > 1 ? ' hints)' : ' hint)') : '');
  }
  function grid(run) {
    var rows = [], line = run.marks.map(function (m) { return EMOJI[m]; });
    while (line.length) rows.push(line.splice(0, 9).join(''));
    return rows.join('\n');
  }
  function text(run) {
    return 'Trail Boss ⛺ ' + (run.all ? 'Everyone made camp' : run.number + '. ' + run.name) + '\n' + result(run) + '\n' + grid(run) + '\nhttps://' + SITE + '/games/trail-boss/';
  }

  // The board as it stood, `box` being where it is on the canvas, over a band with the result.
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
    write(run.all ? count(run, 1) + '/' + run.marks.length : String(run.moves), 96, 800, '#FBF6EA', 46, top + 100, 330);
    write(run.all ? 'Solved' : run.moves === 1 ? 'Move' : 'Moves', 32, 500, '#F3E6CB', 48, top + 146, 330);
    write('Trail Boss', 46, 800, '#E0A23A', 400, top + 62, 400);
    write(run.all ? count(run, 2) + ' in the fewest moves' : run.number + '. ' + run.name + ', fewest is ' + run.fewest, 32, 500, '#FBF6EA', 400, top + 102, 752);
    run.marks.forEach(function (m, i) { x.fillStyle = COLORS[m]; x.fillRect(400 + i * 27, top + 124, 21, 26); });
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
    a.href = URL.createObjectURL(blob); a.download = 'trail-boss.png'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  // True if the phone's share sheet took it, or was closed.
  function sheet(data) {
    return navigator.share(data).then(function () { return true; }, function (e) { return e.name === 'AbortError'; });
  }

  return {
    text: text, grid: grid, picture: picture,
    // Each answers with what to tell the player, or nothing if the share sheet handled it.
    shareText: function (run, phone) {
      function copy() { return copyText(text(run)).then(function () { return 'Copied!'; }); }
      return phone && navigator.share ? sheet({ text: text(run) }).then(function (ok) { return ok ? '' : copy(); }) : copy();
    },
    sharePicture: function (blob, run, phone) {
      var file = new File([blob], 'trail-boss.png', { type: 'image/png' });
      function copy() {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(blob); return 'Saved!'; }
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { return 'Copied!'; }, function () { save(blob); return 'Saved!'; });
      }
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) return sheet({ files: [file], text: text(run) }).then(function (ok) { return ok ? '' : copy(); });
      return Promise.resolve(copy());
    }
  };
})();
