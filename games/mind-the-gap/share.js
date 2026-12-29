// The end screen's Share buttons: a short emoji recap to paste anywhere, and a picture of the finished trail.
// A game is { name, points, winners, rounds }, where rounds holds the emoji of each round's best driver, 'easy' or 'hard'.
window.BAD_ROAD_SHARE = (function () {
  'use strict';
  var SITE = 'letsconvoy.dev', EMOJI = { easy: '⬜', hard: '💥' };

  function recap(game) { return game.rounds.map(function (r) { return EMOJI[r] || r; }).join(''); }
  function heading(game) { return game.winners.length > 2 ? game.winners.length + '-way tie' : game.winners.length > 1 ? game.winners.join(' and ') + ' tied' : game.winners[0] + ' won'; }
  function text(game) {
    return 'Mind the Gap 🚙💥🌵 ' + heading(game) + ' with ' + Math.max.apply(null, game.points.map(function (p) { return p.points; })) + ' points on ' + game.trail +
      '\n' + recap(game) + '\nhttps://' + SITE + '/games/mind-the-gap/';
  }

  // `scene` is a drawing of the whole trail.
  function picture(scene, game) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), W = 1200, H = 675, band = 185, top = H - band;
    c.width = W; c.height = H;
    var h = scene.width * top / W;
    x.drawImage(scene, 0, Math.max(0, (scene.height - h) * 0.45), scene.width, h, 0, 0, W, top);
    x.fillStyle = '#22333F'; x.fillRect(0, top, W, band);
    x.fillStyle = '#C98529'; x.fillRect(0, top, W, 8);
    function write(string, size, weight, color, left, y) { x.font = weight + ' ' + size + 'px Rokkitt, Rockwell, serif'; x.fillStyle = color; x.fillText(string, left, y); }
    write('Mind the Gap', 40, 800, '#E0A23A', 48, top + 60);
    write(heading(game), 76, 800, '#FBF6EA', 46, top + 134);
    // Up to four stand in one row. A bigger party takes two rows of small ones.
    var many = game.points.length > 4;
    game.points.forEach(function (p, i) {
      var left = 640 + (many ? i % 4 : i) * 132, up = top + (many ? 22 + Math.floor(i / 4) * 58 : 36);
      x.fillStyle = p.color; x.beginPath(); x.roundRect(left, up, 116, many ? 50 : 84, 14); x.fill();
      x.textAlign = 'center';
      if (many) { write(p.name, 20, 600, p.ink, left + 42, up + 32); write(String(p.points), 32, 800, p.ink, left + 92, up + 36); }
      else { write(p.name, 24, 600, p.ink, left + 58, up + 28); write(String(p.points), 46, 800, p.ink, left + 58, up + 70); }
      x.textAlign = 'left';
    });
    x.textAlign = 'right'; write(game.trail + '  ·  ' + SITE, 28, 700, '#E0A23A', W - 48, top + 162);
    return new Promise(function (done, fail) { c.toBlob(function (blob) { if (blob) done(blob); else fail(new Error('No picture')); }, 'image/png'); });
  }

  function copyText(string) {
    // The old way, for places that block the clipboard API.
    function old() {
      var box = document.createElement('textarea'), focused = document.activeElement;
      box.value = string; box.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.appendChild(box); box.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      box.remove(); if (focused) focused.focus();
      if (!ok) throw new Error('Could not copy');
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) return new Promise(function (done) { old(); done(); });
    return navigator.clipboard.writeText(string).catch(old);
  }
  function save(blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'mind-the-gap.png'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  // True if the phone's share sheet took it, or was closed.
  function sheet(data) { return navigator.share(data).then(function () { return true; }, function (e) { return e.name === 'AbortError'; }); }

  return {
    text: text, recap: recap, copy: copyText, picture: picture,
    // Each answers with what to tell the player, or nothing if the share sheet handled it.
    shareText: function (game, phone) {
      function copy() { return copyText(text(game)).then(function () { return 'Copied!'; }); }
      return phone && navigator.share ? sheet({ text: text(game) }).then(function (ok) { return ok ? '' : copy(); }) : copy();
    },
    sharePicture: function (blob, game, phone) {
      var file = new File([blob], 'mind-the-gap.png', { type: 'image/png' });
      function copy() {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(blob); return 'Saved!'; }
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { return 'Copied!'; }, function () { save(blob); return 'Saved!'; });
      }
      if (phone && navigator.canShare && navigator.canShare({ files: [file] })) return sheet({ files: [file], text: text(game) }).then(function (ok) { return ok ? '' : copy(); });
      return Promise.resolve(copy());
    }
  };
})();
