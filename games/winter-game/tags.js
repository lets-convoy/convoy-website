// Small words that float over things in the world: a name over everyone's head, and a sign over whatever is being built. The same piece will do for other players.
//   WINTER_TAGS.make(box).show(list, cam)   list: { id, text, at: [x, y, z], far, kind: 'name' | 'site', share, through }, cam: { eye, look, tip, lean, fov, wide, high, hidden(at) }
window.WINTER_TAGS = (function () {
  'use strict';
  var G = window.WINTER_GPU;
  function make(box) {
    var made = {}, tick = 0, seen = {};
    function el(id, kind) { var e = document.createElement('div'); e.className = 'tag ' + kind; e.appendChild(document.createElement('b')); if (kind === 'site') { var i = document.createElement('i'); i.appendChild(document.createElement('u')); e.appendChild(i); } box.appendChild(e); return made[id] = { e: e, b: e.firstChild, u: e.querySelector('u'), w: 60, text: '', on: 0 }; }
    function show(list, cam) {
      tick++; var tall = Math.tan(cam.fov / 2), wide = tall * cam.wide / cam.high, see = G.times(G.turnZ(-cam.lean || 0), G.times(G.turnX(-cam.tip), G.times(G.turnY(-cam.look), G.move(-cam.eye[0], -cam.eye[1], -cam.eye[2])))), put = [], used = {};
      list.forEach(function (t) {
        var p = t.at, z = -(see[2] * p[0] + see[6] * p[1] + see[10] * p[2] + see[14]), d = Math.hypot(p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]); if (z < 0.4 || d > t.far) return; var x = ((see[0] * p[0] + see[4] * p[1] + see[8] * p[2] + see[12]) / z / wide * 0.5 + 0.5) * cam.wide, y = (0.5 - (see[1] * p[0] + see[5] * p[1] + see[9] * p[2] + see[13]) / z / tall * 0.5) * cam.high; if (x < -40 || x > cam.wide + 40 || y < -30 || y > cam.high + 30) return;
        // Whether something's in the way is only looked at now and then, a few each time
        if (!t.through) { var s = seen[t.id] || (seen[t.id] = { at: -99, hid: false }); if (tick - s.at > 9) { s.at = tick - Math.floor(Math.random() * 4); s.hid = cam.hidden(p); } if (s.hid) { t.hid = true; } } put.push({ t: t, x: x, y: y, d: d });
      });
      // The nearest go where they belong. Any that would land on another step up out of its way
      put.sort(function (a, b) { return a.d - b.d; }); var down = []; put.forEach(function (o) {
        var m = made[o.t.id] || el(o.t.id, o.t.kind); if (m.text !== o.t.text) { m.text = o.t.text; m.b.textContent = o.t.text; m.w = m.e.offsetWidth || o.t.text.length * 8 + 14; } var size = Math.max(0.78, Math.min(1.06, 1.12 - o.d * 0.012)), w = m.w * size, h = (o.t.kind === 'site' ? 32 : 21) * size, want = o.t.hid ? 0 : Math.min(1, (o.t.far - o.d) / (o.t.far * 0.3)); m.on += (want - m.on) * 0.25; if (m.on < 0.03) return; used[o.t.id] = 1;
        for (var n = 0; n < 8; n++) { var hit = down.filter(function (q) { return Math.abs(q.x - o.x) < (q.w + w) / 2 + 3 && Math.abs(q.y - o.y) < (q.h + h) / 2 + 2; })[0]; if (!hit) break; o.y = hit.y - (hit.h + h) / 2 - 3; } down.push({ x: o.x, y: o.y, w: w, h: h });
        m.e.style.display = ''; m.e.style.opacity = m.on.toFixed(2); m.e.style.transform = 'translate(' + o.x.toFixed(1) + 'px,' + o.y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + size.toFixed(2) + ')'; if (m.u) m.u.style.width = Math.round((o.t.share || 0) * 100) + '%';
      });
      Object.keys(made).forEach(function (k) { if (!used[k]) made[k].e.style.display = 'none'; });
    }
    return { show: show, clear: function () { Object.keys(made).forEach(function (k) { made[k].e.remove(); }); made = {}; seen = {}; } };
  }
  return { make: make };
})();
