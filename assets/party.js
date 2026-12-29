// The shell a group lives in (party.html). Pages open inside its frame, and the call (talk.js) stays outside it, so
// changing games never cuts anyone off. together.js moves people here; the address after # says which page to open.
(function () {
  'use strict';
  var HOME = new URL('../', document.currentScript.src), frame = document.getElementById('page'), shown = '';
  // Only ever a page of ours, whatever the address says.
  var PAGE = /^(|index\.html|games\/[a-z-]+(\/long)?\/((index|together)\.html)?)(\?[\w=&%.-]*)?(#join-[A-Za-z]{6})?$/;
  var asked = ''; try { asked = decodeURIComponent(location.hash.slice(1)); } catch (e) {}
  if (!PAGE.test(asked)) asked = '';
  var talk = window.CONVOY_TALK({ box: document.getElementById('talk'), home: HOME, page: function () { return frame.contentWindow; } });
  // together.js, in the frame, says who's in the group. A guest's page also hangs up to try again, so leaving only counts
  // if it doesn't try again straight away. The timer lives here, because the page may be gone by then.
  var bye = 0;
  window.CONVOY_SHELL = {
    group: function (g) { clearTimeout(bye); talk.group(g); },
    leaving: function () { clearTimeout(bye); bye = setTimeout(function () { talk.group(null); }, 1500); },
    staying: function () { clearTimeout(bye); }
  };

  // The address bar shows the page inside, so links, bookmarks and reloading work as they always have.
  function mirror() {
    var w = frame.contentWindow, at;
    try { at = w.location.href; if (w.document.title) document.title = w.document.title; } catch (e) { return; }
    if (at === shown || at.indexOf(HOME.href) !== 0) return;
    shown = at; try { history.replaceState(history.state, '', at); } catch (e) {}
  }
  frame.addEventListener('load', function () {
    var w = frame.contentWindow, d;
    try { d = w.document; } catch (e) { return; }
    mirror(); talk.page(w); w.focus();
    // Other sites won't open inside a frame, and leaving would end the call, so they get a tab of their own.
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (a && /^https?:$/.test(a.protocol) && a.origin !== location.origin && a.target !== '_blank') { a.target = '_blank'; a.rel = 'noopener'; }
    }, true);
  });
  setInterval(mirror, 1000); // Pages change their own address without loading anything, such as when a join code appears.
  frame.src = new URL(asked, HOME).href;
})();
