// The end of a game, for any game: the recap, sharing it, and the high score tables. Needs scores.js for the tables, and works without it.
//   var END = CONVOY_END.create({
//     name: 'Camp Kitchen', folder: 'camp-kitchen', icon: '🍳',
//     box: element,                      // an empty element with the id "share", on the end screen
//     lines: function (run) {},          // the recap: [one line of words, then rows of emoji]
//     scene: function (run) {},          // optional: a canvas to put in the picture. Without it there's only the Share button
//     marks: function (run) {},          // optional: colors for the picture's row of squares
//     link: function (run) {},           // optional: what to add to the game's address when sharing, such as '?day=2027-01-15'
//     head: function (run) {}            // optional, for results that aren't points: { big: '5:04.31', small: '1st overall', rows: [['Elephant Hill', '1:45.20', '2nd']] }. Up to four rows, which take the place of the words and squares
//   })
//   END.start({ board, read })           a run begins. The same as CONVOY_SCORES.start. Leave out board for a run that has no table
//   END.show(run, { more })              it ended. run: { score, record, ... and whatever `lines` needs }
//   END.drop()                           it was left, or nobody is playing now
//   END.best(key), END.keep(key, value)  this browser's own best, which survives blocked storage while the page is open
// CONVOY_END.copy(text) and CONVOY_END.send(button, sheet, text) are for anything else worth sending, such as an invite link.
window.CONVOY_END = (function () {
  'use strict';
  var SITE = 'letsconvoy.dev', touch = window.matchMedia('(hover: none) and (pointer: coarse)'), memory = {};

  function copy(string) {
    // The old way, for places that block the clipboard API.
    function old() {
      var box = document.createElement('textarea'), was = document.activeElement; box.value = string; box.style.cssText = 'position:fixed;top:0;opacity:0';
      (document.getElementById('panel') || document.body).appendChild(box); box.select(); // Inside the game, because the rest of the page can be inert.
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} box.remove(); if (was) was.focus({ preventScroll: true }); if (!ok) throw new Error('Could not copy');
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) return new Promise(function (done) { old(); done(); });
    return navigator.clipboard.writeText(string).catch(old);
  }
  // True if the phone's share sheet took it, or was closed.
  function sheet(data) { return navigator.share(data).then(function () { return true; }, function (e) { return e.name === 'AbortError'; }); }
  function answer(button, words) { if (!button.words) button.words = button.textContent; button.textContent = words || button.words; clearTimeout(button.timer); button.timer = setTimeout(function () { button.textContent = button.words; }, 2000); }
  // Phones get the share sheet, computers get the clipboard, and the button says what happened.
  function send(button, data, string) {
    function old() { return copy(string).then(function () { answer(button, 'Copied!'); }, function () { answer(button, 'Didn’t work'); }); }
    if (touch.matches && navigator.share) return sheet(data).then(function (ok) { if (!ok) return old(); });
    return old();
  }
  function save(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000); }

  // A moment from the game, over a band with the result.
  function card(scene, o) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), W = 1200, H = 675, band = 185, top = H - band; c.width = W; c.height = H;
    var k = Math.max(W / scene.width, top / scene.height), w = scene.width * k, h = scene.height * k; x.drawImage(scene, (W - w) / 2, (top - h) * (o.focus == null ? 0.5 : o.focus), w, h);
    x.fillStyle = '#22333F'; x.fillRect(0, top, W, band); x.fillStyle = '#C98529'; x.fillRect(0, top, W, 8);
    function write(string, size, weight, color, left, y, room) { do { x.font = weight + ' ' + size + 'px Rokkitt, Rockwell, serif'; size -= 2; } while (x.measureText(string).width > room && size > 18); x.fillStyle = color; x.fillText(string, left, y); }
    var head = o.head;
    write(head ? head.big : o.score.toLocaleString(), 96, 800, '#FBF6EA', 46, top + 100, 370); write(head ? head.small : o.record ? 'New high score' : 'Score', head ? 40 : 32, head ? 700 : 500, '#F3E6CB', 48, top + (head ? 150 : 146), 340);
    write(o.name, 46, 800, '#E0A23A', 440, top + (head ? 56 : 62), 400);
    if (head) head.rows.forEach(function (row, i) { var four = head.rows.length > 3, y = top + (four ? 87 + i * 28 : 94 + i * 34), size = four ? 25 : 28; write(row[0], size, 500, '#FBF6EA', 440, y, 270); write(row[1], size, 700, '#FBF6EA', 730, y, 130); write(row[2], size, 500, '#F3E6CB', 880, y, 272); });
    else write(o.words, 32, 500, '#FBF6EA', 440, top + 102, 712);
    var marks = !head && o.marks || [], step = Math.min(50, 712 / Math.max(1, marks.length)); marks.forEach(function (color, i) { x.fillStyle = color; x.fillRect(440 + i * step, top + 124, step * 0.82, 26); });
    x.textAlign = 'right'; write(SITE, 30, 700, '#E0A23A', W - 48, top + 60, 300);
    return new Promise(function (done, fail) { c.toBlob(function (blob) { if (blob) done(blob); else fail(new Error('No picture')); }, 'image/png'); });
  }

  function create(o) {
    var SCORES = window.CONVOY_SCORES, run = null, photo = null, link = 'https://' + SITE + '/games/' + o.folder + '/', file = o.folder + '.png';
    function make(tag, id, words) { var e = document.createElement(tag); e.id = id; if (words) e.textContent = words; if (tag === 'button') e.type = 'button'; return e; }
    // stats.js counts presses by these ids.
    var recap = make('div', 'recap'), words = make('button', 'share-text', 'Share'), picture = make('button', 'share-picture', touch.matches ? 'Share picture' : 'Copy picture');
    recap.setAttribute('aria-hidden', 'true'); picture.className = 'quiet'; o.box.appendChild(recap); o.box.appendChild(words); if (o.scene) o.box.appendChild(picture);

    function text() { return o.name + ' ' + o.icon + ' ' + (o.head ? o.head(run).big : run.score.toLocaleString()) + (run.record ? ' 🏆' : '') + '\n' + o.lines(run).join('\n') + '\n' + link + (o.link ? o.link(run) : ''); }
    function snap() { return photo || (photo = card(o.scene(run), { name: o.name, score: run.score, record: run.record, words: o.lines(run)[0], marks: o.marks && o.marks(run), head: o.head && o.head(run), focus: o.focus })); }
    words.addEventListener('click', function () { if (run) send(words, { text: text() }, text()); });
    picture.addEventListener('click', function () {
      if (!run) return;
      snap().then(function (blob) {
        var f = new File([blob], file, { type: 'image/png' });
        function old() {
          if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(blob, file); return 'Saved!'; }
          return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { return 'Copied!'; }, function () { save(blob, file); return 'Saved!'; });
        }
        if (touch.matches && navigator.canShare && navigator.canShare({ files: [f] })) return sheet({ files: [f], text: text() }).then(function (ok) { return ok ? '' : old(); });
        return old();
      }).then(function (said) { answer(picture, said); }, function () { answer(picture, 'Didn’t work'); });
    });

    return {
      start: function (r) { run = photo = null; if (!SCORES) return; if (r && r.board) SCORES.start(r); else SCORES.drop(); },
      show: function (r, more) {
        run = r; photo = null; recap.textContent = o.lines(r).slice(1).join('\n'); if (SCORES) SCORES.finish(r.value == null ? r.score : r.value, more);
        // Ready before it's asked for: phones only share straight from a tap.
        if (o.scene) setTimeout(function () { if (run === r) snap().catch(function () { photo = null; }); }, 400);
      },
      drop: function () { run = null; if (SCORES) SCORES.drop(); }, text: function () { return run ? text() : ''; }, picture: function () { return snap(); },
      best: function (key) { key = o.folder + '-' + key; try { return Math.max(memory[key] || 0, +localStorage.getItem(key) || 0); } catch (e) { return memory[key] || 0; } },
      keep: function (key, v) { key = o.folder + '-' + key; memory[key] = v; try { localStorage.setItem(key, v); } catch (e) {} }
    };
  }
  return { create: create, copy: copy, send: send, card: card };
})();
