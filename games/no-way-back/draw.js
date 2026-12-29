// What you see: the road through the windscreen, the mirror, the other trucks and the dust. The rules are in sim.js, the renderer in gl.js.
//   var D = HOT_DRAW.create(canvas, { keep })    or null without WebGL
//   D.stage(stage, road, town) builds the country, which takes a moment. town: it ends in a village
//   D.tick(sim, dt)            dust, bouncing and falling
//   D.draw(sim, views, o)      views: [{ player, truck, x, y, w, h }] in CSS pixels. o: { calm, time, mirror, kmh }. Leaves v.dial: where to write the speed
window.HOT_DRAW = (function () {
  'use strict';
  var GL = window.HOT_GL, M = GL.M, SIM = window.HOT_SIM, LAND = window.HOT_LAND, MODELS = window.HOT_MODELS, FLY = 0.5;
  function mix(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function create(canvas, how) {
    var R = GL.create(canvas, how && how.keep), land = null, road = null, stage = null, W = 1, H = 1, ratio = 1, puffs = [], looks = [], at = {}, models = {}, needle = null, faces = null, arch = null, extra = [], herd = null, risks = null, here = null, places = [], job = null;
    // The poster look: colors that meet in clean steps, crisp shadows, and truck finishes once their picture has loaded
    if (R && !(how && how.flat)) GL.load(R, window.matchMedia('(hover: none) and (pointer: coarse)').matches ? 1024 : 2048);
    if (!R) return null;
    var coats = []; // Each truck's finish
    function model(t) { var k = t.kind.id + (t.paint || ''); return models[k] || (models[k] = MODELS.truck(t.kind.id, t.paint)); }
    function solid(mesh) { GL.prepare(mesh, LAND.GLOW); return mesh; }
    // The same, for things built of wood, which get a grain
    function timber(mesh) { if (!mesh.ready) { mesh.stuff = {}; ['#6B4A25', '#5A4630', '#8A6238', '#9C7347'].forEach(function (h) { mesh.stuff[h] = GL.STUFF.planks; }); } return solid(mesh); }

    // ---------- Places ----------

    // One stage, or the road that joins two: its land and everything standing on it, all in one world. Usually there's only one. Nearly everything
    // below works on `land`, `road` and so on, so to work on another place, those are swapped for a moment.
    function Place(st, rd, sim, then) { return { stage: st, then: then || null, road: rd, land: null, extra: [], herd: null, risks: null, rests: R.flats(90), rested: [], country: ++country, sim: sim || null, up: 0, link: null, done: false }; }
    function keep() { if (here) { here.land = land; here.extra = extra; here.herd = herd; here.risks = risks; here.rested = rested; } }
    function swap(p) { keep(); here = p; stage = p.stage; road = p.road; land = p.land; extra = p.extra; herd = p.herd; risks = p.risks; rests = p.rests; rested = p.rested; }
    function within(p, f) { if (p === here) return f(); var was = here; swap(p); try { return f(); } finally { swap(was); } }
    function free(p) {
      var l = p.land; places = places.filter(function (q) { return q !== p; }); (p.bits || []).concat(l ? [l] : []).forEach(function (l) {
        l.items.concat(l.foam, l.wet || []).forEach(function (i) { R.free(i.mesh); }); if (l.sky && !places.some(function (q) { return q.land && q.land.sky === l.sky; })) R.free(l.sky);
        Object.keys(l.slabs).forEach(function (k) { R.free(l.slabs[k].mesh); R.free(l.slabs[k].pit); }); Object.keys(l.shards).forEach(function (k) { l.shards[k].forEach(function (p) { R.free(p.mesh); }); }); Object.keys(l.holes).forEach(function (k) { R.free(l.holes[k].lid); R.free(l.holes[k].walls); });
      }); if (p.risks) p.risks.meshes().forEach(function (m) { R.free(m); }); if (p.rests.buffer) R.free(p.rests); p.gone = true;
    }
    function build(st, rd, town, then) { // Six stages of hills would fill a phone, so what was there goes first
      if (job) job = null; places.slice().forEach(free); var p = Place(st, rd, null, then), go; swap(p); go = raise(p, null, town); while (!go.next().done); keep(); places = [p]; fresh(); settle();
    }
    function fresh() { puffs = []; looks = []; tracks.clear(); }
    function settle() { mood = null; tone(land.look, land.look.night ? 1 : 0); }
    // A stage, a little at a time. on: { others, turn } where it's joined to another
    function* raise(p, on, town) {
      var st = p.stage, rd = p.road, how = { poster: R.dressed() }, go, was; if (on) { how.others = on.others; how.turn = on.turn; how.cap = true; } town = town && window.HOT_TOWN; if (town) how.level = town.level(rd);
      // Where the road will carry on, this stage's own ground mustn't be in the way
      if (p.then) { var J = yield* window.HOT_JOINED.making(st, rd, p.then); how.later = [{ road: J.road, from: J.from, to: J.road.n - 1 }]; }
      go = LAND.start(st, rd, MODELS, how); while (!go.work(0)) yield; land = go.made; yield;
      herd = window.HOT_ELK.herd(rd, land, MODELS); Object.keys(MODELS.elk()).forEach(function (k) { var m = MODELS.elk()[k]; if (m.v) solid(m); });
      faces = faces || { heat: solid(MODELS.gauge()), mph: solid(MODELS.gauge(10)), kmh: solid(MODELS.gauge(8)), lamp: solid(MODELS.lamp()) };
      arch = solid(MODELS.arch()); needle = needle || { v: [-0.09, -1, 0, 0.09, -1, 0, 0, 1, 0], c: ['#22333F'], plain: true }; yield;
      extra = [place(arch, rd.finish, 0, 0)]; if (!gate(st, rd)) [-1, 1].forEach(function (side) { var f = place(solid(MODELS.thing('flag')), rd.start, side * (rd.get('w', rd.start) + 0.7), 0); f.s = rd.start; extra.push(f); });
      if (town) { yield; town.lay(st, rd, { pose: M.pose, solid: solid, timber: timber, night: land.look.night }).forEach(function (e) { extra.push(e); }); }
      else [[-14, 'tent'], [-11.5, 'campfire'], [15, 'tent'], [-19, 'cabin']].forEach(function (c, i) { extra.push(place((c[1] === 'cabin' ? timber : solid)(c[1] === 'cabin' && window.HOT_TOWN ? window.HOT_TOWN.cabin(MODELS.thing(c[1]), land.look.night) : MODELS.thing(c[1])), rd.finish + (st.after ? 117 + i * 5 : 30 + i * 12), c[0], c[0] < 0 ? 1.2 : -1.2)); });
      rd.gaps.forEach(function (g) { [-1, 1].forEach(function (side) { var f = place(solid(MODELS.thing('flag')), g.s - 2, side * (rd.get('w', g.s) + 0.5), 0); f.s = g.s - 2; extra.push(f); }); }); // Flags where the road ends in the air
      yield; built(st, rd); yield; yield* crowd(st, rd); yield;
      risks = window.HOT_HAZARDS && window.HOT_HAZARDS.build(st, rd, land, { solid: solid, puff: puff }); if (risks) extra = extra.concat(risks.still);
    }
    // ---------- One stage running into the next ----------

    // J: what joined.js made. The road between them, then the next stage, are built behind the scenes by work(). next: its race, waiting, so what lies on its road can be seen
    function* joining(J, link, far, town) {
      var A = LAND.LOOKS[J.a.look], B = LAND.LOOKS[J.b.look], sky = null, from = J.from, whole = J.to - J.from, parts = 8, bits = link.bits = [], n, go;
      sky = within(places[0], function () { return land.sky; });
      for (n = 0; n < parts; n++) {
        var lo = from + Math.round(whole * n / parts), hi = from + Math.round(whole * (n + 1) / parts);
        go = LAND.start(J.stage, J.road, MODELS, { poster: R.dressed(), look: LAND.between(A, B, n / (parts - 1)), from: lo, to: hi, sky: sky, portal: n === parts - 1, bands: function (i) { return LAND.layers(A, B, clamp((i - from) / whole, 0, 1)); }, others: [{ road: J.road, from: 0, to: lo - 1 }, { road: J.road, from: hi + 1, to: J.road.n - 1 }] });
        while (!go.work(0)) yield; bits.push(go.made);
      }
      function all(k) { return bits.reduce(function (list, b) { return list.concat(b[k]); }, []); }
      var made = Object.assign({}, bits[0], { look: A, items: all('items'), foam: all('foam'), wet: all('wet'), sky: sky }); link.bits = null; yield* warm(link, made);
      link.land = made; link.done = true; yield;
      swap(far); var up = raise(far, { others: [{ road: J.road, from: 0, to: J.to }], turn: J.next.turn }, town); // work() puts things back after every slice
      for (;;) { if (here !== far) swap(far); if (up.next().done) break; yield; }
      keep(); yield* warm(far, land); far.done = true;
    }
    // Hand it all to the graphics card before it's needed, or it would all happen the moment it comes into view
    function* warm(p, l) { for (var list = l.items.concat(l.foam), i = 0; i < list.length; i++) { R.send(solid(list[i].mesh)); yield; } for (i = 0, list = p === here ? extra : p.extra; i < list.length; i++) { R.send(solid(list[i].mesh)); if (!(i & 3)) yield; } }
    function prepare(J, next, town, then) {
      if (job && job.J === J || places.some(function (p) { return p.link === J; })) return; places.slice().forEach(function (p) { if (p !== here) free(p); });
      var link = Place(J.stage, J.road), far = Place(J.b, J.next, next, then); link.link = J; far.up = J.next.up; far.after = J; here.before = J; job = { J: J, link: link, far: far, go: joining(J, link, far, town) }; places.push(link, far);
    }
    // Some more of it, for up to ms milliseconds. True once there's nothing left to do
    function work(ms) {
      if (!job) return true; var was = here, end = performance.now() + ms, d = false;
      try { do d = job.go.next().done; while (!d && performance.now() < end); } finally { if (here !== was) swap(was); } if (d) job = null; return d;
    }
    // Everyone moves on: to the road between ('link'), or the next stage. shift: what to add to a place on the old road to get it on the new one
    function onto(which, shift) {
      while (job && !(which === 'link' && job.link.done)) work(50); var p = places.filter(function (q) { return which === 'link' ? q.link : q.after; }).pop(); if (!p) return false; swap(p);
      looks.forEach(function (l) { if (l && l.tracks) { l.tracks.last = null; l.tracks.s = l.tracks.s.map(function (s) { return s + shift; }); } }); mood = null; return true;
    }
    // What can be seen from here: this place, and whichever of its neighbors isn't hidden by the bends of the cutting
    function around2(s, v) {
      var t = s.trucks[v.truck], J = here.link, list = [here]; places.forEach(function (p) {
        if (p === here || !p.done && p.stage === (J || {}).b || !p.land) return;
        if (J ? p.before === J ? t.s < J.middle : p.after === J && p.done && t.s >= J.middle : p.link && p.done && (p.link === here.before || t.s < road.start + 320)) list.push(p);
      }); return list;
    }
    // Land nobody can see any more goes
    function tidy(s, views) {
      if (places.length < 2) return; var J = here.link; places.slice().forEach(function (p) {
        if (p !== here && (J ? p.before === J && views.every(function (v) { return s.trucks[v.truck].s > J.middle + 20; }) : here.after && (p.before === here.after || p.link === here.after && views.every(function (v) { return s.trucks[v.truck].s > road.start + 330; })))) free(p);
      });
    }
    // The colors of the air, light and weather for one player: between the two on the way through the cutting, and the stage's own everywhere else
    var mood = null, dark = 0, mixed = {};
    function tone(L, night) { if (mood === L && dark === night) return; mood = L; dark = night; R.edge(L.edge); R.shines(L.haze, L.edge); R.night(night); }
    function through(J, s) { return clamp((s - J.middle + 50) / 100, 0, 1); }
    function feel(s, v) {
      var J = here.link, k, A, B, key; if (!J) { tone(land.look, land.look.night ? 1 : 0); return 0; } k = through(J, s.trucks[v.truck].s); A = LAND.LOOKS[J.a.look]; B = LAND.LOOKS[J.b.look]; key = Math.round(k * 24); if (mixed.J !== J) mixed = { J: J }; k = key / 24;
      tone(mixed[key] || (mixed[key] = LAND.between(A, B, k)), mix(A.night ? 1 : 0, B.night ? 1 : 0, k)); return k;
    }
    // What a truck is driving through, for its dust and the weather around it
    function local(t) { var J = here.link; return J ? LAND.LOOKS[(t.s < J.middle ? J.a : J.b).look] : land.look; }

    // People who came to watch, and what they brought. They're only for looks: they stand well off the road, and only where there's room.
    // The same stage always has the same crowd. The Scenic Route has none, since nothing there may look like a race
    // The timber arch you start under, as wide as the road
    function gate(st, rd) {
      var P = window.HOT_PROPS; if (!P || st.road.some(function (p) { return p[3] && p[3].gag; })) return false;
      var g = place(timber(P.get('gate')), rd.start, 0, 0), k = Math.max(1, (rd.get('w', rd.start) + 0.4) / 5.7); g.s = rd.start; g.r = 10; g.at = g.at.slice(); for (var n = 0; n < 3; n++) g.at[n] *= k; extra.push(g); return true;
    }
    // Something to steer by, a good way off the road: one or two a stage, where the ground lets it stand
    var SIGHTS = { hills: ['lookout', 'ruin'], forest: ['lookout', 'ruin'], forestfog: ['ruin'], aspens: ['ruin', 'headframe'], aspenfog: ['ruin'], alpine: ['headframe', 'lookout'], summitcloud: ['ruin'], talus: ['headframe', 'ruin'], talusnight: ['headframe'], mesa: ['stonearch', 'headframe'], redrock: ['stonearch', 'headframe'], slickrock: ['stonearch', 'ruin'], dusk: ['stonearch', 'ruin'], badlands: ['headframe', 'ruin'], storm: ['headframe', 'ruin'], creek: ['ruin'], dunes: ['ruin'], night: ['lookout'], snow: ['lookout', 'headframe'], powder: ['lookout'], frozen: ['ruin'], cinder: ['lavaspire', 'headframe'], lava: ['lavaspire', 'lavaspire'], lavanight: ['lavaspire'], eruption: ['lavaspire', 'lavaspire'] }, WIDE = { stonearch: 13, headframe: 7, lookout: 4, lavaspire: 6, ruin: 4 };
    function sights(st, rd, roll) {
      (SIGHTS[st.look] || []).forEach(function (name, n) {
        var r = WIDE[name], many = SIGHTS[st.look].length;
        for (var go = 0; go < 60; go++) {
          var s = rd.start + (rd.finish - rd.start) * (n + 0.15 + roll() * 0.7) / many, side = roll() < 0.5 ? -1 : 1, far = r + 16 + roll() * 34; rd.at(s, at);
          var x = at.x + Math.cos(at.th) * side * far, z = at.z + Math.sin(at.th) * side * far, low = 1e9, high = -1e9, ok = !rd.walled(s) && !rd.over(s);
          for (var q = 0; q < 9 && ok; q++) { var a = q * Math.PI / 4, f = land.floor(x + (q < 8 ? Math.cos(a) * r : 0), z + (q < 8 ? Math.sin(a) * r : 0)); if (!f || f.wet || f.out < 9) ok = false; else { low = Math.min(low, f.h); high = Math.max(high, f.h); } }
          if (!ok || high - low > r * 0.3 || low < at.y - 7) continue;
          var wear = name === 'stonearch' ? { rock: land.look.steep } : {}, raw = window.HOT_PROPS.get(name, wear), mesh;
          if (/headframe|lookout/.test(name)) mesh = timber(raw); else { if (!raw.ready) { raw.stuff = {}; raw.c.forEach(function (h) { raw.stuff[h] = GL.STUFF.rock; }); } mesh = solid(raw); }
          extra.push({ mesh: mesh, at: M.pose(x, low - 0.15, z, at.th + (name === 'stonearch' ? side * (0.5 + roll()) : roll() * 6.28), 0, 0), x: x, z: z, r: r + 8 }); return;
        }
      });
    }
    var CAMP = { hills: 1, forest: 1, aspens: 1, mesa: 1, badlands: 1, creek: 1, redrock: 1, dusk: 1, slickrock: 1 }, WEARS = [{}, { jacket: '#A3352A', cap: '#22333F' }, { jacket: '#3C5361', cap: '#E0A23A' }, { jacket: '#6F8F72', cap: '#FBF6EA' }];
    function* crowd(st, rd) {
      var P = window.HOT_PROPS, seed = 7, who = 0; if (!P || st.road.some(function (p) { return p[3] && p[3].gag; })) return;
      for (var i = 0; i < st.id.length; i++) seed = (seed * 31 + st.id.charCodeAt(i)) % 65521;
      function roll() { seed = (seed * 75 + 74) % 65537; return seed / 65537; }
      // Flat, dry ground level with the road, `r` meters around, or nothing goes there. x: how far past the road's edge
      function put(name, s, side, past, turn, r, wear) {
        if (s < 4 || s > rd.len - 20 || rd.walled(s) || rd.over(s)) return false; rd.at(s, at); var x = side * (at.w + past), cx = Math.cos(at.th), sx = Math.sin(at.th), px = at.x + cx * x, pz = at.z + sx * x, low = 1e9, high = -1e9, d = r * 0.7;
        for (var q = 0; q < 5; q++) { var f = land.floor(px + (q ? (q % 2 ? d : -d) : 0), pz + (q ? (q > 2 ? d : -d) : 0)); if (!f || f.wet || f.out < Math.min(past, 1.2)) return false; low = Math.min(low, f.h); high = Math.max(high, f.h); }
        if (high - low > 0.25 + r * 0.22 || Math.abs(low - at.y) > 1.6) return false;
        var e = { mesh: (name === 'flagstand' ? timber : solid)(P.get(name, wear)), at: M.pose(px, low - 0.03, pz, at.th + turn, 0, 0), x: px, z: pz, r: r + 2, s: s }; if (name === 'fanup') { e.hop = who; e.y = e.at[13]; } extra.push(e);
        if (rested.length < rests.n) { var p = [], w = r * (name === 'camper' ? 0.6 : 0.8); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { var X = px + (c[0] * cx - c[1] * sx) * w, Z = pz + (c[0] * sx + c[1] * cx) * w, g = land.floor(X, Z); p.push(X, (g ? g.h : low) + 0.08, Z); }); rests.set(rested.length, p, '#111B22', 0.3, true); rested.push(s); }
        return true;
      }
      // Half turned toward whoever is coming
      function fans(s, side, n, past) { for (var i = 0; i < n; i++) { put(roll() < 0.4 ? 'fanup' : 'fan', s + i * 1.3 + roll() * 0.5, side, past + roll() * 1.4, -side * (1.8 + roll() * 0.6), 0.45, WEARS[who++ % 4]); } }
      sights(st, rd, roll); yield; var end = rd.finish, lively = !land.look.weather;
      [-1, 1].forEach(function (side) { fans(rd.start + 14, side, 2, 2.8); fans(rd.start + 24, side, 2, 3.2); fans(end - 9, side, 4, 2.8); fans(end + 3, side, 2, 3); });
      put('flagstand', rd.start + 19, 1, 2.6, -2.2, 1) || put('flagstand', rd.start + 19, -1, 2.6, 2.2, 1); put('flagstand', end - 3, -1, 3, 2.2, 1) || put('flagstand', end - 3, 1, 3, -2.2, 1);
      if (lively) [-1, 1].forEach(function (side) { if (put('canopy', end - 18, side, 5.5, 0, 1.8, side < 0 ? { cloth: '#E0A23A' } : {})) { put('chair', end - 18.6, side, 5, -side * 1.9, 0.4); put('chair', end - 17.2, side, 5.1, -side * 1.7, 0.4, { cloth: '#3C5361' }); } });
      if (CAMP[st.look]) put('camper', end - 32, -1, 6, 0, 3.4) || put('camper', end - 32, 1, 6, Math.PI, 3.4);
      yield; rd.gaps.forEach(function (g) { [-1, 1].forEach(function (side) { fans(g.s - 16, side, 3, 3); fans(g.to + 14, side, 2, 3); }); });
      // Old tires around the outside of the sharpest bends, and somebody who knows where to stand
      var tight = [], n = Math.round(24 / rd.ds); for (i = Math.round((rd.start + 60) / rd.ds); i < Math.round((end - 60) / rd.ds); i++) { var k = Math.abs(rd.k[i]), top = k > 0.028; for (var j = i - n; top && j <= i + n; j++) if (Math.abs(rd.k[j]) > k || Math.abs(rd.k[j]) === k && j < i) top = false; if (top) tight.push(i); }
      tight.forEach(function (i) { var s = i * rd.ds, side = -Math.sign(rd.k[i]); for (var j = -2; j < 3; j++) put('tires', s + j * 3.2, side, 1.5, j, 0.45, j % 2 ? { cloth: '#FBF6EA' } : {}); if (roll() < 0.6) fans(s + 9, -side, 2, 3.2); });
    }
    // Bridges, snow sheds and rock arches stand over the road, a module every 8 m, until the road under them goes
    function built(st, rd) {
      for (var i = 0; i < rd.n - 4; i += 4) {
        var name = rd.bridge[i + 2] && rd.bridge[i] ? 'bridge' : rd.wall[i] === 2 && rd.wall[i + 4] === 2 ? 'shed' : ''; if (!name) continue;
        var s = (i + 2) * rd.ds, w = rd.get('w', s), e = { mesh: timber(MODELS.thing(name)), s: s, r: 9 }; rd.at(s, at); var a = M.pose(at.x, at.y, at.z, at.th, Math.atan(at.g), 0); for (var n = 0; n < 3; n++) a[n] *= w / 5; e.at = a; e.x = at.x; e.z = at.z; extra.push(e);
      }
      (st.arches || []).forEach(function (m, n) { var a = place(solid(MODELS.thing('rockarch')), rd.start + m, 0, n % 2 ? 0.12 : -0.1); a.r = 16; extra.push(a); });
    }
    function place(mesh, s, x, turn) { road.at(s, at); return { mesh: mesh, at: M.pose(at.x + Math.cos(at.th) * x, at.y - (Math.abs(x) > at.w + 1 ? 0.35 : 0), at.z + Math.sin(at.th) * x, at.th + (turn || 0), 0, 0), x: at.x, z: at.z, r: 9 }; }

    // ---------- Where a truck is, and how it's leaning ----------

    function look(i) { return looks[i] || (looks[i] = { bob: 0, lean: 0, nod: 0, dip: 0, spin: 0, dust: 0, wheel: 0, seen: 0, sunk: 0, drift: 0, sway: 0, swing: 0, tip: 0, tips: 0 }); }
    function pose(t, calm) {
      var l = look(t.i), x = t.x, y = t.y + here.up, roll = l.lean, pitch, yaw; road.at(t.s, at);
      if (Math.abs(x) > at.w + 0.5) y -= Math.min(0.3, (Math.abs(x) - at.w - 0.5) * 0.3);
      pitch = Math.atan(at.g) + l.nod + (t.air > 0 ? clamp(t.vy * 0.02, -0.2, 0.15) - at.g * 0.5 : 0); yaw = at.th + t.head;
      if (!calm) y += l.bob;
      if (t.down > 0) { // Over it goes. Down the mountain if there's a drop, into the bushes if there isn't.
        var p = 1 - t.down / SIM.ROLL, side = Math.sign(x) || 1, out = t.lost === 'drop' ? 1 : t.lost === 'bushes' ? 0.5 : t.lost === 'hole' || t.lost === 'gap' ? 0.04 : 0.12;
        x += side * out * 20 * p; y += Math.abs(Math.sin(Math.min(1, p * 1.2) * Math.PI * 2)) * 1.6 * (1 - p) - (t.lost === 'drop' ? p * p * 22 : t.lost === 'hole' || t.lost === 'gap' ? p * p * 11 : 0); roll += side * ease(p * 1.15) * Math.PI * (t.lost === 'drop' ? 6 : t.lost === 'hole' || t.lost === 'gap' ? 0.5 : 4); if (t.lost === 'hole' || t.lost === 'gap') pitch -= p * 1.1; yaw += p * side * 1.2; y += 0.5 * Math.sin(Math.min(1, p) * Math.PI);
        if (Math.abs(x) > at.w + 1) y = Math.max(y, land.height(at.x + Math.cos(at.th) * x, at.z + Math.sin(at.th) * x) + 0.7); // Down the slope, not into it
      }
      if (t.home && t.ground === 'deep') { y -= Math.min(0.55, (t.s - road.finish - 14) * 0.04) - (calm ? 0 : Math.sin(t.s + t.i + l.drift) * 0.07); roll += calm ? 0 : Math.sin(l.drift * 0.8 + t.i * 2) * 0.05; } // Afloat, more or less
      if (l.sunk) { y -= l.sunk * l.sunk * 7; pitch += l.sunk * 0.55; roll += l.sunk * 0.3 * (t.i % 2 ? 1 : -1); } // Went down with the road
      return { x: at.x + Math.cos(at.th) * x, y: y, z: at.z + Math.sin(at.th) * x, yaw: yaw, pitch: pitch, roll: roll, road: at.th };
    }

    function puff(x, y, z, r, color, a, vx, vy, vz, life) { if (puffs.length < 340) puffs.push({ x: x, y: y, z: z, r: r, r0: r, color: color, a0: a, a: a, vx: vx || 0, vy: vy || 0, vz: vz || 0, age: 0, life: life || 1 }); }
    function burst(t, n, color, r, up) { var p = pose(t); for (var i = 0; i < n; i++) puff(p.x + (Math.random() - 0.5) * 2, p.y + 0.3, p.z + (Math.random() - 0.5) * 2, r * (0.6 + Math.random() * 0.7), color, 0.75, (Math.random() - 0.5) * 6, up * (0.4 + Math.random() * 0.6), (Math.random() - 0.5) * 6, 0.7 + Math.random() * 0.5); }
    // Splinters or leaves, thrown up in front
    function bits(t, colors) { var p = pose(t); for (var i = 0; i < 26; i++) { var before = puffs.length; puff(p.x + Math.sin(p.yaw) * 3 + (Math.random() - 0.5) * 4, p.y + 0.6 + Math.random() * 2, p.z - Math.cos(p.yaw) * 3 + (Math.random() - 0.5) * 4, 0.08 + Math.random() * 0.16, colors[i % colors.length], 1, (Math.random() - 0.5) * 9 + Math.sin(p.yaw) * t.v, 3 + Math.random() * 6, (Math.random() - 0.5) * 9 - Math.cos(p.yaw) * t.v, 1); if (puffs.length > before) puffs[before].stone = true; } }
    // Elk run when they're honked at or bumped. Once everyone is past, the road coming apart behind them will do it too
    function elk(s, dt) {
      s.things.forEach(function (g) {
        if (g.what !== 'elk') return; var was = herd.where(g.i), late = g.gone && g.gone - s.time < 3.5; if (!was && late) return; // Long gone when you joined
        if (!was && Math.abs(g.s - s.trucks[0].s) > 400 && !s.trucks.some(function (t) { return Math.abs(g.s - t.s) < 400; })) return;
        var near = null, least = 1e9; s.trucks.forEach(function (t) { var d = Math.abs(t.s - g.s); if (!t.out && d < least) { least = d; near = t; } }); if (near) { road.at(near.s, at); near = { x: at.x + Math.cos(at.th) * near.x, z: at.z + Math.sin(at.th) * near.x }; }
        herd.tick(g.i, { s: g.s, x: g.x, way: g.way, run: !!g.gone || s.front > g.s - 24 && !s.trucks.some(function (t) { return !t.out && t.s < g.s + 3; }), eye: near }, dt);
      });
    }
    function tick(s, dt, calm) {
      if (!land) return; here.sim = s; places.forEach(function (p) { if (p !== here && p.before && p.sim) p.sim.time += dt; }); // What was falling when they left goes on falling
      falling(s, dt); elk(s, dt); if (risks) risks.tick(s, dt);
      s.trucks.forEach(function (t) {
        var l = look(t.i); track(s, t, l); l.drift += dt * 1.7; if (t.out) l.sunk = Math.min(3, l.sunk + dt); var g = t.ground, rough = g === 'rough' ? 1 : g === 'scree' ? 0.75 : g === 'mud' || g === 'deep' ? 0.6 : g === 'gravel' ? 0.32 : 0.18, k = Math.min(1, t.v / 22), worn = SIM.FACES[road.worn(t.s)]; if (worn && Math.abs(t.x) < road.get('w', t.s)) rough += worn.shake; l.wheel += t.v * dt / 0.4;
        l.bob = t.air > 0 ? 0 : (Math.sin(t.s * 0.9) * 0.6 + Math.sin(t.s * 2.3 + t.i) * 0.4) * 0.05 * (rough + clamp(1 - (t.s - s.front) / 70, 0, 1) * 0.8) * k; l.dip = Math.max(0, l.dip - dt * 3);
        var lean = clamp(-t.steer * t.v * 0.0022 - t.slip * 0.1, -0.09, 0.09), nod = (t.brake && t.v > 2 ? -0.035 : t.push || t.kick ? 0.018 : 0) - l.dip * 0.05;
        l.lean += (lean - l.lean) * Math.min(1, dt * 7); l.nod += (nod - l.nod) * Math.min(1, dt * 7);
        // The charm on the mirror is a weight on a string: bends and brakes throw it, and it swings back
        for (var left = Math.min(0.1, dt); left > 0; left -= 0.017) { var bit = Math.min(0.017, left); l.swing += ((clamp(-t.steer * t.v * 0.022, -0.6, 0.6) + l.lean * 1.5 + l.bob * 2 - l.sway) * 46 - l.swing * 2.6) * bit; l.sway = clamp(l.sway + l.swing * bit, -1, 1); l.tips += ((clamp((t.brake && t.v > 2 ? -0.45 : t.push || t.kick ? 0.35 : 0) + l.bob * 3, -0.6, 0.6) - l.tip) * 46 - l.tips * 2.6) * bit; l.tip = clamp(l.tip + l.tips * bit, -0.8, 0.8); }
        if (!t.out && (t.down > 0 || t.v > 7 && t.air <= 0)) {
          l.dust -= dt * (t.down > 0 ? 2.2 : (0.5 + k) * (Math.abs(t.slip) > 0.12 || t.push ? 1.7 : 1));
          while (l.dust < 0) {
            l.dust += 0.075; var p = pose(t), wet = g === 'water' || g === 'deep', side = Math.random() < 0.5 ? -0.75 : 0.75, back = 1.9;
            puff(p.x + Math.cos(p.yaw) * side - Math.sin(p.yaw) * back, p.y + 0.25, p.z + Math.sin(p.yaw) * side + Math.cos(p.yaw) * back, wet ? 0.35 : 0.42, wet ? '#CFE3EA' : g === 'mud' ? '#6B4632' : local(t).dust, g === 'mud' || wet ? 0.8 : g === 'ice' ? 0.25 : 0.5, (Math.random() - 0.5) * 2 + Math.sin(p.road) * t.v * 0.25, wet || g === 'mud' ? 3 + Math.random() * 2 : 0.7 + Math.random(), (Math.random() - 0.5) * 2 - Math.cos(p.road) * t.v * 0.25, wet || g === 'mud' ? 0.6 : 1.1);
          }
        }
        // Stuck: the wheels throw water about
        if (t.stuck > 0 && Math.random() < dt * 30) { var w0 = pose(t); puff(w0.x + (Math.random() - 0.5) * 2.4, w0.y + 0.3, w0.z + (Math.random() - 0.5) * 3, 0.35, '#CFE3EA', 0.8, (Math.random() - 0.5) * 4, 3 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.6); }
        // Weather, only around people
        var sort = local(t).weather; if (sort && s.players[t.i] && !t.out) for (l.sky = (l.sky || 0) + dt * (calm ? 25 : 70); l.sky > 1; l.sky--) { var ash = sort === 'ash', far = 6 + Math.random() * 34 + t.v * 0.6, off = (Math.random() - 0.5) * 34; road.at(Math.min(road.len - 2, t.s + far), at); puff(at.x + Math.cos(at.th) * off, at.y + 1 + Math.random() * 9, at.z + Math.sin(at.th) * off, ash ? 0.05 : 0.07, ash && Math.random() < 0.4 ? '#F0A03C' : ash ? '#A08878' : '#FBF6EA', 0.9, ash ? 0.6 : 5, ash ? 0.5 : -2.2, 1.5, 1.4); }
        // Steam, before it boils and much more after
        if ((t.boil || t.heat > 0.8) && t.down <= 0 && Math.random() < dt * (t.boil ? 26 : 9)) { var q = pose(t); puff(q.x + Math.sin(q.yaw) * 1.35 + (Math.random() - 0.5) * 0.7, q.y + 1.25, q.z - Math.cos(q.yaw) * 1.35 + (Math.random() - 0.5) * 0.7, t.boil ? 0.2 : 0.11, '#FBF6EA', 0.6, Math.sin(q.road) * t.v * 0.86, 1.3, -Math.cos(q.road) * t.v * 0.86, 0.7); }
      });
      puffs = puffs.filter(function (p) { p.age += dt; var k = p.age / p.life; if (p.stone) p.vy -= 16 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (!p.stone) { p.r = p.r0 * (1 + k * 2.4); p.a = p.a0 * (1 - k); } return k < 1; });
    }
    // Dust along the edge where the road is going, and out of the places that drop away
    var smoke = 0;
    function falling(s, dt) {
      function cloud(d, x, r) { road.at(Math.max(1, d), at); puff(at.x + Math.cos(at.th) * x, at.y + 0.2, at.z + Math.sin(at.th) * x, r * (0.7 + Math.random() * 0.8), Math.random() < 0.25 ? land.look.steep : land.look.dust, 0.7, (Math.random() - 0.5) * 3, 2 + Math.random() * 3.5, (Math.random() - 0.5) * 3, 1.1 + Math.random() * 0.5); }
      var w = road.get('w', Math.max(0, s.front)); if (s.front > 0 && s.rush > 1 && s.trucks.some(function (t) { return Math.abs(t.s - s.front) < 230; })) for (smoke += dt * 34; smoke > 1; smoke--) cloud(s.front + (Math.random() - 0.6) * 14, (Math.random() - 0.5) * 2.4 * w, 1.1);
      // Where a road is giving way: dust spurts from the cracks, stones fly, and then it all billows up
      s.falls.forEach(function (f) {
        var a = 9; s.trucks.forEach(function (t) { var seen = t.saw && t.saw[f.i]; if (seen !== undefined && (s.players[t.i] || !s.players.length)) a = Math.min(a, s.time - seen); });
        if (a > 1.7) return; var wide = road.get('w', f.s);
        function over() { return f.side * (0.2 + Math.random() * 0.9) * wide; }
        for (var n = dt * (a < 0.6 ? 18 : 36 * (1.7 - a)) + Math.random(); n >= 1; n--) cloud(f.s + Math.random() * 24, over(), a < 0.6 ? 0.25 : 0.75);
        for (n = dt * (a < 0.9 ? 70 : 0) + Math.random(); n >= 1; n--) { road.at(f.s + Math.random() * 20, at); var x = over(), before = puffs.length; puff(at.x + Math.cos(at.th) * x, at.y + 0.3, at.z + Math.sin(at.th) * x, 0.14 + Math.random() * 0.24, Math.random() < 0.4 ? '#22333F' : land.look.steep, 1, (Math.random() - 0.5) * 6, 5 + Math.random() * 7, (Math.random() - 0.5) * 6, 0.9); if (puffs.length > before) puffs[before].stone = true; }
      });
    }
    function event(s, e) {
      var t = e.truck != null ? s.trucks[e.truck] : null; if (!land || !t) return;
      if (e.type === 'splash') { if (t.home) burst(t, 70, '#CFE3EA', 1.1, 13); else burst(t, 22, '#CFE3EA', 0.6, 6); } else if (e.type === 'through') { burst(t, 14, land.look.dust, 0.5, 4); bits(t, e.what === 'bigtree' ? ['#5F7A3C', '#46583A'] : ['#E0A23A', '#F3E6CB', '#A9672F']); } else if (e.type === 'land') { look(t.i).dip = e.hard; burst(t, 8, land.look.dust, 0.6, 2); } else if (e.type === 'roll') burst(t, 20, land.look.dust, 0.9, 4); else if (e.type === 'free') burst(t, 26, '#CFE3EA', 0.7, 6); else if (e.type === 'boil') burst(t, 10, '#FBF6EA', 0.4, 4); else if (e.type === 'out') burst(t, 26, land.look.dust, 1.2, 5); else if (e.type === 'knock') burst(t, 5, land.look.dust, 0.4, 2); else if (e.type === 'kick') burst(t, 16, land.look.dust, 0.8, 4);
    }

    // ---------- The eye ----------

    // ---------- On the ground: shadows and tire tracks ----------

    // What tires leave behind on soft ground: a color, and how strong
    var SOFT = { snow: ['#7390A0', 0.5], powder: ['#7390A0', 0.6], sand: ['#7E5A2C', 0.38], mud: ['#22150E', 0.5] }, LONG = 2, KEEP = 220, tracks = R.flats(5 * KEEP * 2), shade = R.flats(40), rests = null, rested = [], streaks = R.flats(22), shaded = 0, streaked = false;
    // A point on top of the road, or just off it
    function on(s, x, up) { road.at(s, at); return [at.x + Math.cos(at.th) * x, at.y + up - Math.max(0, Math.min(0.3, (Math.abs(x) - at.w - 0.5) * 0.3)), at.z + Math.sin(at.th) * x]; }
    function track(s, t, l) {
      var sort = SOFT[t.ground], m = model(t), back = t.s - m.wheels[2][2]; if (!l.tracks) l.tracks = { from: 0, to: 0, s: [] }; var k = l.tracks;
      // The road takes its tracks with it
      while (k.from < k.to && k.s[k.from % KEEP] < s.front + 10) { lift(t.i, k.from % KEEP); k.from++; }
      if (!sort || t.air > 0 || t.down > 0 || t.out || t.i > 4) { k.last = null; return; }
      if (k.last && back - k.last.s < LONG && back >= k.last.s) return;
      var now = { s: back, x: t.x - Math.sin(t.head) * m.wheels[2][2] }; now.at = m.wheels.slice(2).map(function (w) { return [on(back, now.x + w[0] - 0.14, 0.05), on(back, now.x + w[0] + 0.14, 0.05)]; });
      if (k.last && back > k.last.s && back - k.last.s < 9) { var n = k.to % KEEP; if (k.to - k.from >= KEEP) k.from++; k.to++; k.s[n] = k.last.s; now.at.forEach(function (p, j) { var q = k.last.at[j]; tracks.set((t.i * KEEP + n) * 2 + j, q[0].concat(q[1], p[1], p[0]), sort[0], sort[1]); }); }
      k.last = now;
    }
    function around(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
    function lift(i, n) { tracks.set((i * KEEP + n) * 2); tracks.set((i * KEEP + n) * 2 + 1); }
    // Under every truck, and whatever stands in the road
    function shadows(s) {
      var n = 0; shade.clear(); shaded = 0; rested.forEach(function (d, i) { if (d != null && d < s.front + 4) { rests.set(i); rested[i] = null; } });
      function put(d, x, long, wide, turn, a) {
        if (n >= shade.n || d < s.front + 4 || road.missing(d)) return; var c = Math.cos(turn), k = Math.sin(turn), p = [];
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { var f = q[1] * long, r = q[0] * wide; p.push.apply(p, on(Math.max(0, d + f * c - r * k), x + f * k + r * c, 0.06)); }); shaded = n + 1; shade.set(n++, p, '#111B22', a, true);
      }
      s.trucks.forEach(function (t) { if (t.out || t.down > 0 || t.home && t.ground === 'deep' || s.falls.some(function (f) { return f.open && t.s > f.s && t.s < f.to && t.x * f.side > 0; })) return; var m = model(t).size, high = Math.max(0, t.y + here.up - road.get('y', t.s)), k = 1 / (1 + high * 0.35); put(t.s, t.x, m.l * 0.62 * k, m.w * 0.66 * k, t.head, 0.42 * k); });
      s.things.forEach(function (g) { var kind = SIM.THINGS[g.what]; if (g.what === 'elk') { var e = herd.where(g.i); if (e && !e.off) put(e.s, e.side, 0.4, 1.1, around(e.face - road.get('th', e.s)), 0.36); return; } if (g.gone || kind.dip || kind.secret || g.what === 'post' || g.what === 'cone' && n > 25 || !s.trucks.some(function (t) { return s.players[t.i] && g.s > t.s - 40 && g.s < t.s + 120; })) return; put(g.s, g.x, kind.long && !kind.drives ? kind.r * 1.3 : (kind.long || kind.r) * 1.12, kind.long && !kind.drives ? kind.long * 1.1 : kind.r * 1.12, g.turn || 0, 0.36); });
    }

    // Boosting, the air goes past in thin lines. They keep to the edges, so the road ahead stays clear
    function lines(e, c, k, time) {
      var a = M.pose(e.x, e.y, e.z, e.yaw, e.pitch, e.roll);
      function spot(k, on) { return M.point(a, x + tx * k, y + ty * k, Math.min(-0.5, z + on)).slice(0, 3); }
      for (var n = 0, x, y, z, tx, ty; n < streaks.n; n++) {
        var way = n % 2 ? 1 : -1, h = Math.sin(n * 7.31) * 0.5 + 0.5, turn = (0.02 + ((n >> 1) + h * 0.6) / 11 * 0.42) * Math.PI, far = 3.4 + (n * 5 % 7) * 0.45, go = (time * (1.5 + h * 0.5) + n * 0.387) % 1, long = 4 + h * 5;
        z = -46 + go * 44; x = Math.cos(turn) * far * way; y = Math.sin(turn) * far * 0.8; tx = -Math.sin(turn) * way * 0.02; ty = Math.cos(turn) * 0.02;
        streaks.set(n, [].concat(spot(-1, 0), spot(1, 0), spot(1, long), spot(-1, long)), mood.line, k * 0.75 * Math.min(1, go * 4));
      }
      R.lay(streaks, c);
    }

    // Where a player looks from: their driver's seat, on the way from one seat to another, or outside when it's all gone wrong.
    function eye(s, v, o) {
      var t = s.trucks[v.truck], p = pose(t, o.calm), m = model(t), inside = true, e;
      if (t.out) { // Watching from solid ground, for now
        inside = false; road.at(Math.min(road.len - 2, t.s + 26), at); e = { x: at.x + Math.cos(at.th) * 1.5, y: at.y + 8, z: at.z + Math.sin(at.th) * 1.5 }; e.yaw = Math.atan2(p.x - e.x, -(p.z - e.z)); e.pitch = -0.28; e.roll = 0;
      } else if (t.down > 0 || t.home && !o.inside || v.outside) { // Watching from behind
        inside = false; road.at(Math.max(4, t.s - (t.home ? 9 : 10)), at); var hx = clamp(t.x * 0.5, -3, 3), dx, dz; e = { x: at.x + Math.cos(at.th) * hx, y: at.y + (t.lost === 'drop' && !t.home ? 7 : 3.6), z: at.z + Math.sin(at.th) * hx };
        dx = p.x - e.x; dz = p.z - e.z; e.yaw = Math.atan2(dx, -dz); e.pitch = Math.atan2(Math.max(p.y, at.y - 9) + 0.8 - e.y, Math.hypot(dx, dz)); e.roll = 0;
      } else {
        var a = M.pose(p.x, p.y, p.z, p.yaw, p.pitch, p.roll), q = M.point(a, m.eye[0], m.eye[1], m.eye[2]), ahead = road.get('th', t.s + 9 + t.v * 0.45) - p.road - t.head;
        // The driver looks into the bend a little, and keeps their head steadier than the truck
        e = { x: q[0], y: q[1], z: q[2], yaw: p.yaw + clamp(ahead * 0.3, -0.16, 0.16), pitch: p.pitch * 0.8 - 0.03, roll: o.calm ? 0 : p.roll * 0.45 };
        // The ground shakes as the road ahead gives way
        var jolt = o.calm ? 0 : s.falls.reduce(function (most, f) { var a = age(s, f, v.truck); return a >= 0 && a < 1.2 && f.s > t.s - 8 ? Math.max(most, 1 - a / 1.2) : most; }, 0);
        if (jolt) { e.y += Math.sin(s.time * 61) * 0.035 * jolt; e.pitch += Math.sin(s.time * 47) * 0.007 * jolt; e.roll += Math.sin(s.time * 39) * 0.012 * jolt; }
      }
      if (v.was !== v.truck) { if (v.was != null && v.eye && !o.calm) { v.from = v.eye; v.fly = 0; } v.was = v.truck; }
      if (v.fly < 1) {
        // Out of one seat and into the other
        var k = ease(v.fly), f = v.from, turn = Math.atan2(Math.sin(e.yaw - f.yaw), Math.cos(e.yaw - f.yaw)), far = Math.hypot(e.x - f.x, e.z - f.z), up = Math.sin(k * Math.PI) * Math.min(14, 2.5 + far * 0.12);
        inside = false; e = { x: mix(f.x, e.x, k), y: mix(f.y, e.y, k) + up, z: mix(f.z, e.z, k), yaw: f.yaw + turn * k, pitch: mix(f.pitch, e.pitch, k) - Math.sin(k * Math.PI) * 0.3, roll: 0 };
      } else v.eye = e;
      e.inside = inside; e.truck = t; return e;
    }
    function camera(e, w, h, fov, far, mirrored) {
      var L = mood || land.look, a = M.pose(e.x, e.y, e.z, e.yaw, e.pitch, e.roll), view = M.undo(a), lens = M.lens(fov, w / h, e.near || 0.12, far + 200, mirrored), c = GL.rgb(L.haze);
      // The haze passes through the color of the middle mountains on its way out, so each distance has a tone of its own
      var mids = GL.rgb(L.mid), tint = [0, 1, 2].map(function (i) { return c[i] + (mids[i] - c[i]) * 0.38; }), low = [SUN[0], mix(EVENING[(here.link ? here.link.a : stage).look] || 0.4, EVENING[(here.link ? here.link.b : stage).look] || 0.4, blend), SUN[2]];
      var turn = view.slice(); turn[12] = turn[13] = turn[14] = 0;
      return { see: M.mul(lens, view), turn: M.mul(M.lens(fov, w / h, 0.01, 10, mirrored), turn), view: view, eye: [e.x, e.y, e.z], right: [a[0], a[1], a[2]], up: [a[4], a[5], a[6]], tan: Math.tan(fov / 2) * w / h, far: far, haze: c, thick: mix(0.94, 1, dark), from: mix(70, 45, dark), over: mix(far - 100, 170, dark), steps: L.night ? 5 : 7, sun: SUN, line: L.line, wide: 1.5, mirrored: mirrored, lamps: v0.lamps, beams: v0.beams,
        mid: L.night || L.air ? null : tint, low: low, cool: L.line === '#7390A0' ? [0.72, 0.81, 0.93] : L.ridge === 'mesa' ? [0.72, 0.68, 0.74] : [0.66, 0.70, 0.80] };
    }
    // The sun you see, ahead and to the left at the start. For shadows it is lower, and lower still toward evening, so they stretch. Inside the truck, light falls on the dials
    var SUN = [-0.55, 0.78, -0.3], INSIDE = [-0.42, 0.78, 0.46], EVENING = { dusk: 0.28, frozen: 0.3 }, REACH = 130, GRID = 26, country = 0, v0 = { lamps: new Float32Array(18), beams: new Float32Array(18) };
    function shows(c, x, y, z, r) { var p = M.point(c.view, x, y, z), d = -p[2]; return d > -r && d < c.far + r && Math.abs(p[0]) < d * c.tan + r * 1.4; }

    function lamps(s, first) {
      for (var i = 0; i < 6; i++) {
        var t = i === 0 ? s.trucks[first] : s.trucks[i - 1]; if (!t || i > 0 && t.i === first) { v0.lamps.set([0, -9999, 0], i * 3); v0.beams.set([0, 1, 0], i * 3); continue; }
        var p = pose(t, true), dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw), y = Math.sin(p.pitch) - 0.05; v0.lamps.set([p.x + dx * 1.2, p.y + 1.3, p.z + dz * 1.2], i * 3); var l = Math.hypot(dx, y, dz); v0.beams.set([dx / l, y / l, dz / l], i * 3);
      }
    }

    // The bend sign points right. For left bends it's turned inside out, not round, or its back would face the driver.
    var left = null;
    function lefty() { if (left) return left; var m = MODELS.thing('chevron'), v = []; for (var i = 0; i < m.v.length; i += 9) [0, 6, 3].forEach(function (j) { v.push(-m.v[i + j], m.v[i + j + 1], m.v[i + j + 2]); }); return (left = { v: v, c: m.c }); }
    function longer(k) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]; }
    // Boosting: fire out of the back, so you can see who's at it. Drawn after the dust, which would hide it.
    function flames(s, c, mine, o) {
      return s.trucks.filter(function (t) { return t.i !== mine && (t.push || t.kick) && !t.home && !t.out && t.down <= 0; }).map(function (t) {
        var p = pose(t, o.calm), time = o.time || 0, k = o.calm ? 1 : 1 + 0.3 * Math.sin(time * 47 + t.i * 2) * Math.sin(time * 31);
        return { x: p.x, y: p.y, z: p.z, mesh: solid(MODELS.flame()), line: false, at: M.mul(M.pose(p.x, p.y, p.z, p.yaw, p.pitch, p.roll), M.mul(M.pose(0, 0, model(t).pipe, 0, 0, 0), longer(k))) };
      }).filter(function (f) { return shows(c, f.x, f.y, f.z, 5); });
    }
    // The things a road goes through. They go down with it, and the house has doors that fly open for whoever's coming
    function big(s, c, g, list, time, o) {
      road.at(g.s, at); var x = at.x + Math.cos(at.th) * g.x, z = at.z + Math.sin(at.th) * g.x; if (!shows(c, x, at.y, z, 16)) return;
      var gone = clamp((s.front + 18 - g.s) / 15, 0, 1), A = SIM.THINGS[g.what], a = M.pose(x, at.y - gone * gone * 14, z, at.th, Math.atan(at.g) + (A.wash && !o.calm ? Math.sin(time * 1.9) * 0.05 : 0), gone * 0.2);
      list.push({ mesh: solid(MODELS.thing(A.wash && g.side < 0 ? 'washingleft' : g.what)), at: a }); if (g.what !== 'drivethru') return;
      [4.83, -4.83].forEach(function (end) {
        var open = s.trucks.reduce(function (most, t) { var d = t.s - (g.s - end); return t.out ? most : Math.max(most, clamp(d < 0 ? (d + 6) / 3 : (7 - d) / 4, 0, 1)); }, 0) * 1.9;
        [-1, 1].forEach(function (side) { list.push({ mesh: solid(MODELS.thing('door')), at: M.mul(a, M.pose(side * 2.66, 0, end, side < 0 ? -open : Math.PI + open, 0, 0)) }); });
      });
    }
    function pale(kind) {
      var m = models['pale ' + kind], t; if (m) return m; t = model({ kind: { id: kind }, paint: '' }); function wash(mesh) { return { v: mesh.v, c: mesh.c.map(function (c) { return c === t.wheel.c[0] ? '#8FA3AB' : '#FBF6EA'; }) }; }
      return (models['pale ' + kind] = { body: wash(t.body), wheel: wash(t.wheel), wheels: t.wheels });
    }
    // Your best run, driving beside you: pale, and see-through. It fades as you catch it, so it never hides the road. g: { kind, s, x, up, head }
    function ghost(g, c, o) {
      road.at(g.s, at); var x = at.x + Math.cos(at.th) * g.x, y = at.y + g.up, z = at.z + Math.sin(at.th) * g.x, far = Math.hypot(x - c.eye[0], z - c.eye[2]), much = 0.62 * clamp((far - 5) / 9, 0, 1); if (much < 0.02 || !shows(c, x, y, z, 5)) return;
      var m = pale(g.kind), a = M.pose(x, y, z, at.th + g.head, Math.atan(at.g), 0); solid(m.body); solid(m.wheel);
      R.faint([{ mesh: m.body, at: a }].concat(m.wheels.map(function (w) { return { mesh: m.wheel, at: M.mul(a, M.pose(w[0], w[1], w[2], 0, o.calm ? 0 : -g.s / 0.5, 0)) }; })), c, much);
    }
    // Rivers, fords and what's under the bridges. A piece over the road goes when the road under it does
    var wades = new Float32Array(18);
    function waters(s, c, o, who, seated) {
      if (!R.dressed() || !land.wet || !land.wet.length) return; var list = land.wet.filter(function (w) { return shows(c, w.x, w.y || c.eye[1], w.z, w.r) && (w.s == null || !s || w.s > s.front - 6 && !s.falls.some(function (f) { return f.side === w.side && w.end > f.s && w.s < f.to && age(s, f, who) >= 0; })); }); if (!list.length) return;
      wades.fill(0); if (seated) s.trucks.forEach(function (t, i) { if (i > 5 || t.out || t.air > 0 || !/water|deep/.test(t.ground)) return; road.at(t.s, at); wades[i * 3] = at.x + Math.cos(at.th) * t.x; wades[i * 3 + 1] = at.z + Math.sin(at.th) * t.x; wades[i * 3 + 2] = 1; });
      R.wet(list, c, (o.time || 0) * (o.calm ? 0.2 : 1) % 3600, wades, land.tone);
    }
    // Everything that moves, or can be knocked over
    function moving(s, c, mine, o) {
      var list = [], time = o.time || 0;
      s.trucks.forEach(function (t) {
        if (t.i === mine || look(t.i).sunk > 1.7) return; var p = pose(t, o.calm), m = model(t); if (!shows(c, p.x, p.y, p.z, 5)) return;
        if (mine < 0 && Math.hypot(p.x - c.eye[0], p.y + m.eye[1] - c.eye[1], p.z - c.eye[2]) < 2.4) return; // Flying out of one seat or into another, the inside of the body would fill the screen
        var a = M.pose(p.x, p.y, p.z, p.yaw, p.pitch, p.roll); solid(m.body); solid(m.wheel); list.push({ mesh: m.body, at: a, coat: coats[t.i] });
        if (t.pants > 0) list.push({ mesh: solid(MODELS.thing('pants')), at: M.mul(a, M.pose(0, m.size.h + 0.72, 0.3, 0, -0.35, o.calm ? 0 : Math.sin(time * 13 + t.i) * 0.12)) }); // Caught on the roof, where everyone can see
        m.wheels.forEach(function (w, n) { list.push({ mesh: m.wheel, at: M.mul(a, M.pose(w[0], w[1] - look(t.i).bob, w[2], n < 2 ? t.steer * 0.4 : 0, -look(t.i).wheel, 0)) }); });
      });
      return list;
    }
    // Whatever stands on the road, or beside it. s: this place's own race, if there is one yet
    function standing(s, c, list, o) {
      var time = o.time || 0;
      if (s) s.things.forEach(function (g) {
        if (g.what === 'elk') { var e = herd.where(g.i); if (e && (e.off || e.s > s.front + 3) && shows(c, e.x, e.y, e.z, 3)) herd.parts(g.i).forEach(function (p) { list.push(p); }); return; }
        var out = g.gone ? 4 - (g.gone - s.time) : 0; if (out > 4 || out < 0) return; if (g.s < road.start - 10 || g.s < s.front + 3) return;
        if (SIM.THINGS[g.what].secret) { big(s, c, g, list, time, o); return; }
        // Between canyon walls there's only room for small bend signs, right at the edge
        road.at(g.s, at); var narrow = g.what === 'chevron' && road.walled(g.s) === 1, side = narrow ? Math.sign(g.x) * (at.w + 0.15) : g.x, x = at.x + Math.cos(at.th) * side, z = at.z + Math.sin(at.th) * side; if (!shows(c, x, at.y, z, 4)) return;
        var kind = SIM.THINGS[g.what], y = at.y - (Math.abs(side) > at.w + 0.6 ? 0.3 : 0), yaw = at.th + (g.turn || 0), pitch = 0, roll = 0;
        if (kind.drives) yaw += (g.face || 0) * Math.PI / 2; // Side on as it crosses, so you can see what it is
        if (out) { x += Math.sin(at.th) * out * 9 + Math.cos(at.th) * g.way * out * 5; z += -Math.cos(at.th) * out * 9 + Math.sin(at.th) * g.way * out * 5; y += Math.max(-0.2, out * 6 - out * out * 7); roll = -g.way * out * 5; pitch = -out * 3; }
        if (kind.dip) { list.push({ mesh: solid(MODELS.thing(g.what)), line: false, at: M.pose(x, y, z, g.i * 1.7, 0, 0) }); return; }
        list.push({ mesh: solid(g.left ? lefty() : MODELS.thing(g.what === 'utv' ? ['utv', 'utvred', 'utvblue'][g.i % 3] : g.what)), at: narrow ? M.mul(M.pose(x, y, z, yaw, pitch, roll), scale(0.6)) : M.pose(x, y, z, yaw, pitch, roll) });
      });
      land.foam.forEach(function (f) { if (f.from > front(s) && shows(c, f.x, f.y, f.z, f.r)) { var o = ((time * f.flow) % 12 + 12) % 12; list.push({ mesh: f.mesh, line: false, at: M.pose(f.c * o, 0, f.s * o, 0, 0, 0) }); } });
      if (risks && s) risks.list(s, time, o.calm, list, function (x, z, r) { return shows(c, x, c.eye[1], z, r); }, c.eye);
      extra.forEach(function (e) { if ((e.s == null || e.s > front(s)) && shows(c, e.x, e.at ? e.at[13] : c.eye[1], e.z, e.r + 6)) { if (e.hop != null) e.at[13] = e.y + (o.calm ? 0 : Math.abs(Math.sin(time * 5 + e.hop * 1.7)) * 0.16); list.push(e); } });
    }
    function front(s) { return s ? s.front : -1e9; }
    // How long ago truck `who` saw a fall start to go, or -1 while it still looks like road. Someone coming up behind
    // sees it happen all over again in front of them, at the same distance as whoever was first.
    function age(s, f, who) {
      var t = s.trucks[who], seen = t && t.saw && t.saw[f.i];
      if (seen !== undefined) return s.time - seen;
      return f.open && (!t || t.driver < 0 || t.s >= f.s) ? s.time - f.open + SIM.FALL.drop : -1; // Already behind them, or nobody's there to watch it go
    }
    // Pieces of road on their way down, the near ones first. Each buckles up with its far end in the air, which is what shows
    // from a driver's seat, and then goes.
    var HEAVE = 0.32;
    function pieces(list, a, f, th, out) {
      list.forEach(function (p) {
        var go = 0.04 + Math.max(0, p.i * road.ds - f.s) * 0.016 + p.h * 0.2, d = a - go, at = p.at, up, pitch, roll, big = 0.5 + p.h;
        if (d < 0) { var k = ease(a / go); up = -0.12 * p.h * k; pitch = p.j * 0.07 * k; roll = (p.h - 0.5) * 0.1 * k; }
        else if (d < HEAVE) { var h = Math.sin(d / HEAVE * Math.PI / 2); up = h * big * 1.3; pitch = h * big * 0.75; roll = (p.h - 0.5) * 0.1 + p.j * h * 1.1; }
        else { var q = d - HEAVE; up = big * 1.3 - q * 2 - q * q * 16; pitch = big * 0.75 + q * (1.5 + p.j * 4); roll = (p.h - 0.5) * 0.1 + p.j * (1.1 + q * 4); }
        if (up > -15) out.push({ mesh: p.mesh, line: false, at: M.mul(M.pose(at[0], at[1] + up, at[2], th, pitch, roll), M.mul(M.pose(0, 0, 0, -th, 0, 0), M.pose(-at[0], -at[1], -at[2], 0, 0, 0))) });
      });
    }
    // A length of road: whole, or slab by slab once it's coming apart. How far gone each half is depends only on the rules' clock.
    function pave(s, t, out, under, who) {
      if (!s) { out.push(t); return; } var falls = s.falls.filter(function (f) { return f.s < t.end && f.to > t.s && age(s, f, who) >= 0; }); if (s.front < t.s - 8 && !falls.length) { out.push(t); return; }
      for (var n = t.from; n < t.to; n++) [-1, 1].forEach(function (side) {
        var mid = (n + 0.5) * 8, h = Math.sin(n * 7.3 + side * 2.1), p = (s.front - mid + 5 + h * 2.5) / 24, b = land.slab(n, side);
        var f = falls.filter(function (f) { return f.side === side && mid > f.s && mid < f.to; })[0];
        if (f) { var list = []; pieces(land.shard(n, side), age(s, f, who), f, road.get('th', mid), list); Array.prototype.push.apply(out, list); Array.prototype.push.apply(under.inside, list); if (under.falls.indexOf(f) < 0) under.falls.push(f); return; }
        if (p <= 0) { out.push({ mesh: b.mesh, line: false }); return; } out.push({ mesh: b.pit, line: false }); if (p >= 1) return;
        var a = b.at; out.push({ mesh: b.mesh, line: false, at: M.mul(M.pose(a[0], a[1] - p * p * 11, a[2], 0, h * p * 0.7, side * p * (0.4 + h * 0.3)), M.pose(-a[0], -a[1], -a[2], 0, 0, 0)) });
      });
    }
    // What stands still throws its shadow through a map of what the sun sees, worked out again only every few metres. slot: whose view it's for
    function sunlight(slot, e, c) {
      if (mood.night || !R.dressed()) return; var x = Math.round((e.x + Math.sin(e.yaw) * 62) / GRID) * GRID, z = Math.round((e.z - Math.cos(e.yaw) * 62) / GRID) * GRID, y = Math.round(e.y / GRID) * GRID;
      R.shadows(slot, shown.map(function (p) { return p.country; }).concat(x, y, z).join(), c.low, [x, y, z], REACH, function () { keep(); return shown.reduce(function (all, p) { return all.concat(p.land.items.filter(function (t) { return (t.line && !t.small || t.casts) && Math.hypot(t.x - x, t.z - z) < REACH + t.r + 20; }), p.extra.filter(function (t) { return Math.hypot(t.x - x, t.z - z) < REACH + 40; })); }, []); });
    }
    // Whatever moves throws a flat one of its own, on the slope of the road under it
    function pressed(s, c, o) {
      var list = [];
      function put(d, x, z, y, parts) { if (d < s.front + 3 || road.missing(d)) return; road.at(d, at); var g = [x, y == null ? at.y : y, z, at.g, at.th]; parts.forEach(function (p) { p.under = g; list.push(p); }); }
      s.trucks.forEach(function (t) {
        if (t.out || t.down > 0 || t.home && t.ground === 'deep' || s.falls.some(function (f) { return f.open && t.s > f.s && t.s < f.to && t.x * f.side > 0; })) return; var p = pose(t, o.calm), m = model(t); if (!shows(c, p.x, p.y, p.z, 9)) return;
        var a = M.pose(p.x, p.y, p.z, p.yaw, p.pitch, p.roll); put(t.s, p.x, p.z, null, [{ mesh: solid(m.body), at: a }].concat(m.wheels.map(function (w) { return { mesh: solid(m.wheel), at: M.mul(a, M.pose(w[0], w[1] - look(t.i).bob, w[2], 0, 0, 0)) }; })));
      });
      s.things.forEach(function (g) {
        if (g.what === 'elk') { var e = herd.where(g.i); if (e && !e.off && shows(c, e.x, e.y, e.z, 5)) put(e.s, e.x, e.z, e.y, herd.parts(g.i).map(function (p) { return { mesh: p.mesh, at: p.at }; })); return; }
        var kind = SIM.THINGS[g.what]; if (g.gone || kind.dip || kind.secret) return; road.at(g.s, at); var narrow = g.what === 'chevron' && road.walled(g.s) === 1; if (narrow) return;
        var x = at.x + Math.cos(at.th) * g.x, z = at.z + Math.sin(at.th) * g.x, y = at.y - (Math.abs(g.x) > at.w + 0.6 ? 0.3 : 0); if (!shows(c, x, y, z, 5) || Math.hypot(x - c.eye[0], z - c.eye[2]) > 140) return;
        put(g.s, x, z, y, [{ mesh: solid(g.left ? lefty() : MODELS.thing(g.what === 'utv' ? ['utv', 'utvred', 'utvblue'][g.i % 3] : g.what)), at: M.pose(x, y, z, at.th + (g.turn || 0) + (kind.drives ? (g.face || 0) * Math.PI / 2 : 0), 0, 0) }]);
      });
      R.pressed(list, c);
    }
    var shown = [], blend = 0, seat = null; // seat: the place whose race is on
    function scene(s, c, mine, o, who) {
      var J = here.link, night = dark > 0.5; if (J && blend > 0) R.flat(skyOf(J, 'before'), c.turn, skyOf(J, 'after'), blend); else R.flat(land.sky, c.turn);
      var ground = [], put = [], under = { falls: [], inside: [] }, things = moving(s, c, mine, o), holes = [], joined = shown.length > 1;
      shown.forEach(function (p) { within(p, function () {
        var q = p === seat ? s : p.sim, n = land.items.length, onward = shown.some(function (o) { return o.link && o.link.a === p.stage; }); under.falls = []; if (risks && q && risks.pose(q)) p.country = ++country; standing(q, c, things, o); // A tower that has come down throws its shadow somewhere else
       
        for (var i = 0; i < n; i++) { var t = land.items[i]; if (t.cap && joined || t.later && onward || o.small && t.line && Math.hypot(t.x - c.eye[0], t.z - c.eye[2]) > c.far * 0.5 || t.small && Math.hypot(t.x - c.eye[0], t.z - c.eye[2]) > 150 || !shows(c, t.x, c.eye[1], t.z, t.r)) continue; if (t.road) pave(q, t, ground, under, who); else if (t.crack == null || q && t.crack > q.front && cracking(q, t.crack, who)) (t.line ? put : ground).push(t); }
        under.falls.forEach(function (f) { holes.push(land.hole(f)); });
      }); });
      // Near things first, so far ones hidden behind them cost nothing
      put.sort(function (a, b) { return Math.hypot(a.x - c.eye[0], a.z - c.eye[2]) - Math.hypot(b.x - c.eye[0], b.z - c.eye[2]); });
      R.solid(things, c); var line = c.line; if (o.small) c.line = ''; R.solid(put, c); R.solid(ground, c); c.line = line; shown.forEach(function (p) { within(p, function () { waters(p === seat ? s : p.sim, c, o, who, p === seat); }); }); R.lay(tracks, c); if (R.dressed() && !night) pressed(s, c, o); else { R.lay(shade, c); shown.forEach(function (p) { R.lay(p.rests, c); }); }
      R.under(holes.map(function (h) { return { mesh: h.lid, line: false }; }), holes.map(function (h) { return { mesh: h.walls, line: false }; }).concat(under.inside), c);
      if (o.ghost) ghost(o.ghost, c, o);
      // One right in front of the eye would cover the whole windscreen
      R.puffs(puffs.filter(function (p) { return shows(c, p.x, p.y, p.z, p.r) && Math.hypot(p.x - c.eye[0], p.y - c.eye[1], p.z - c.eye[2]) > (o.small ? 16 : 2.2 + p.r * 2); }), c); // Your own dust would fill the mirror
      var fire = flames(s, c, mine, o); if (fire.length) R.solid(fire, c);
    }
    // The sky at one end of a joined road: `before` it, or `after`. The land that belongs to it may be gone
    function skyOf(J, end) { var p = places.filter(function (q) { return q[end] === J && q.land; })[0]; return p ? p.land.sky : land.sky; }
    // Cracks shoot across just before the pieces start to move
    function cracking(s, at, who) { return s.falls.some(function (f) { var a = f.s === at ? age(s, f, who) : -1; return a >= 0 && a < 0.3; }); }
    // The hole in the steering wheel, and the shape of its spokes and hub, to match steering() in models.js
    var CLOCK = [], SPOKES = [[-0.142, 0.018], [-0.031, 0.018], [-0.013, 0.034], [0.013, 0.034], [0.031, 0.018], [0.142, 0.018], [0.142, -0.018], [0.031, -0.018], [0.018, -0.031], [0.018, -0.142], [-0.018, -0.142], [-0.018, -0.031], [-0.031, -0.018], [-0.142, -0.018]];
    for (var hour = 0; hour < 12; hour++) CLOCK.push([Math.cos(hour * Math.PI / 6) * 0.142, Math.sin(hour * Math.PI / 6) * 0.142]);
    // The inside of the truck, over the top of everything
    function cab(e, v, o, w, h, fov) {
      var t = e.truck, m = model(t), l = look(t.i), tilt = o.calm ? 0 : 1, items = [], L = mood; R.nearer();
      // The truck moves around the driver's steadier head
      var a = M.pose(0, l.bob * 0.35 * tilt, 0, t.head * 0 + 0, l.nod * 0.4 * tilt, l.lean * 0.35 * tilt), yaw = (e.yaw - pose(t, o.calm).yaw) * (h > w ? 0.2 : 1); // An upright screen is so narrow that a full glance into a bend would hide the speed
      var c = camera({ x: m.eye[0], y: m.eye[1], z: m.eye[2], yaw: yaw, pitch: -0.03, roll: 0, near: 0.06 }, w, h, fov, 20); c.from = -1; c.over = 0.01; c.haze = GL.rgb('#111B22'); c.thick = 0.42 * dark; c.line = '#FBF6EA'; if (L.line === '#7390A0') c.line = L.line; c.wide = 1.5; c.sun = INSIDE;
      R.night(false); solid(m.cab); solid(m.steer.mesh); var way = pose(t, o.calm).yaw, cs = Math.cos(way), sn = Math.sin(way); items.push({ mesh: m.cab, at: a, coat: coats[t.i], sun: [INSIDE[0] * cs + INSIDE[2] * sn, INSIDE[1], INSIDE[2] * cs - INSIDE[0] * sn] });
      // Each kind of screen has room for the dials in a different place. Down is measured as a slope from the driver's eye.
      var fit = h > w ? { wheel: 0.85, hub: 0.27, lamps: 0.25, down: 0.4 } : v.snug ? { wheel: 1, hub: 0.309, lamps: 0.335, down: 0.452 } : { wheel: 1, hub: 0.325, lamps: 0.31, down: 0.482 };
      // It turns far enough to see, but not so far that a spoke hides the warning lights
      var wheel = M.mul(a, M.mul(M.mul(M.pose(m.steer.at[0], m.eye[1] - fit.hub, m.steer.at[2], 0, m.steer.tilt, 0), scale(fit.wheel)), M.pose(0, 0, 0, 0, 0, t.steer * (v.snug ? 0.4 : 0.6))));
      items.push({ mesh: m.steer.mesh, at: wheel });
      // Somebody's pants, flat against the windscreen until the wind takes them
      if (t.pants > 0) {
        var off = ease(1 - t.pants / 0.45), flap = o.calm ? 0 : o.time, wide2 = h > w ? 0.62 : 0.88;
        items.push({ mesh: solid(MODELS.thing('pants')), at: M.mul(a, M.mul(M.pose(m.eye[0] + 0.06 + off * 0.5, m.eye[1] + 0.3 + off * 0.8 + Math.sin(flap * 21) * 0.008, m.eye[2] - 0.86, Math.sin(flap * 17) * 0.05, -0.25 + Math.sin(flap * 24) * 0.05, 0.13 + off * 1.1 + Math.sin(flap * 9) * 0.03), scale(wide2, wide2 * 0.72, 1))) });
      }
      // The mirror hangs from the roof and moves with the truck, and an air freshener hangs from the mirror. v.mirror: where the page has room for the glass
      v.glass = null;
      if (v.mirror) {
        var off = 0.62, q = v.mirror, px = 2 * Math.tan(angle(w, h) / 2) / v.h * off, gw = q.w * px, gh = q.h * px, rim = 5 * px, up = (v.h / 2 - (q.y - v.y + q.h / 2)) * px - 0.03 * off, key = [q.w, q.h, q.y - v.y, v.h].join();
        if (v.hung !== key) { if (v.rear) R.free(v.rear); v.hung = key; v.rear = solid(MODELS.rearview(gw, gh, rim, 0.39 - up)); } // 0.39: the roof, above the driver's eye
        var hung = M.mul(a, M.pose(m.eye[0], m.eye[1] + up, m.eye[2] - off)); items.push({ mesh: v.rear, at: hung });
        items.push({ mesh: solid(MODELS.thing('charm')), at: M.mul(hung, M.mul(M.pose(0, -gh / 2 - rim, -0.01, 0, l.tip * tilt, l.sway * tilt), scale(gh * 0.85 / 0.15))) });
        var see = M.mul(c.see, hung), xs = [], ys = []; v.rear.pane.forEach(function (p) { var f = M.point(see, p[0], p[1], p[2]); xs.push((f[0] / f[3] + 1) / 2 * v.w); ys.push((1 - f[1] / f[3]) / 2 * v.h); });
        v.glass = { see: see, pane: v.rear.pane, x: v.x + Math.min.apply(null, xs), y: v.y + Math.min.apply(null, ys), r: v.x + Math.max.apply(null, xs), b: v.y + Math.max.apply(null, ys) };
      }
      // Speed on the left, heat on the right, as big as the part of the dash in view allows
      var g = m.gauge, away = m.eye[2] - g.at[2], half = angle(w, h) / 2, sees = Math.tan(half) * w / h * away, top = -0.21, low = -Math.tan(half + 0.03) * away + 0.008;
      var big = h > w ? sees * 0.205 / g.r : v.snug ? 0.8 : Math.min(v.square ? 0.84 : 1.05, sees * 0.27 / g.r, (top - low) / 2.32 / g.r), apart = Math.min(v.snug ? 0.19 : v.square ? 0.25 : g.apart, sees - g.r * 1.2 * big), high = m.eye[1] + (h > w ? -0.205 : v.snug ? -0.2 : Math.min(top - g.r * 1.16 * big, Math.max(-0.3, low + g.r * 1.16 * big)));
      function gauge(face, x, full) {
        items.push({ mesh: face, at: M.mul(a, M.mul(M.pose(x, high, g.at[2]), scale(big))) });
        items.push({ mesh: needle, line: false, at: M.mul(a, M.mul(M.pose(x, high, g.at[2] + 0.012, 0, 0, mix(-2.356, 2.356, full)), M.mul(scale(g.r * big * 0.45), M.pose(0, 0.75, 0)))) });
      }
      gauge(faces.heat, g.at[0] + apart, t.boil ? 1 + Math.sin(o.time * 40) * 0.03 : t.heat);
      gauge(o.kmh ? faces.kmh : faces.mph, g.at[0] - apart, clamp(t.v / 44.704, 0, 1.03)); // 100 mph, and as good as 160 km/h
      // Where its number goes on the page, since the drawing can't write
      var p = M.mul(c.see, M.mul(a, M.pose(g.at[0] - apart, high, g.at[2]))), n = p[15];
      v.dial = { x: (p[12] / n + 1) / 2 * v.w, y: (1 - p[13] / n) / 2 * v.h, r: g.r * big / (m.eye[2] - g.at[2]) / Math.tan(fov / 2) * v.h / 2 };
      // Two warning lights on the dash, seen through the top of the wheel: what's in the way, and the next bend. They need about 95 pixels.
      var z = g.at[2] + 0.004, near = m.eye[2] - z, wide = Math.max(fit.lamps, 98 * Math.tan(fov / 2) * 2 / v.h) * near, tallness = wide * 0.47, y = m.eye[1] - near * fit.down;
      [-1, 1].forEach(function (side) { items.push({ mesh: faces.lamp, at: M.mul(a, M.mul(M.pose(g.at[0] + side * (wide - tallness) / 2, y, z - 0.012), scale(tallness / 2, tallness / 2, 1))) }); });
      function spot(x, up, deep, on) { var q = M.mul(c.see, M.mul(on || a, M.pose(x, on ? up : y, on ? deep : z))); return { x: (q[12] / q[15] + 1) / 2 * v.w, y: (1 - q[13] / q[15]) / 2 * v.h }; }
      var from = spot(g.at[0] - wide / 2), to = spot(g.at[0] + wide / 2), long = Math.hypot(to.x - from.x, to.y - from.y);
      v.lamps = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, w: long, h: long * tallness / wide, turn: Math.atan2(to.y - from.y, to.x - from.x) };
      // The page always lies over the drawing, so the lights are cut to what shows inside the rim, less the spokes and hub
      var hub = spot(0, 0, 0, wheel), far = function (q) { return Math.hypot(q.x - hub.x, q.y - hub.y); };
      v.lamps.inside = CLOCK.map(function (q) { var front = spot(q[0], q[1], 0.022, wheel), back = spot(q[0], q[1], -0.022, wheel); return far(front) < far(back) ? front : back; });
      v.lamps.spokes = SPOKES.map(function (q) { return spot(q[0], q[1], 0.012, wheel); });
      R.solid(items, c); R.night(dark);
    }
    // How much is in view, top to bottom, before speed widens it
    function angle(w, h) { return (h > w ? 78 : w / h > 2.4 ? 58 : 62) * Math.PI / 180; }
    function scale(x, y, z) { var m = M.make(); m[0] = x; m[5] = y || x; m[10] = z || x; return m; }

    function draw(s, views, o) {
      if (!land || R.lost) return; tidy(s, views); seat = here; R.draws = R.triangles = 0; shadows(s);
      views.forEach(function (v, slot) {
        blend = feel(s, v); shown = around2(s, v); var x = Math.round(v.x * ratio), y = Math.round(v.y * ratio), w = Math.max(2, Math.round(v.w * ratio)), h = Math.max(2, Math.round(v.h * ratio)), t = s.trucks[v.truck];
        if (v.fly == null) v.fly = 1; if (v.fly < 1) v.fly = Math.min(1, v.fly + o.dt / FLY);
        var rush = o.calm ? 0 : clamp((t.v - 23) / 12, 0, 1); v.rush = (v.rush || 0) + (rush - (v.rush || 0)) * Math.min(1, o.dt * 3);
        var fov = angle(w, h) * (1 + v.rush * 0.1), e = eye(s, v, o), c;
        lamps(s, v.truck); c = camera(e, w, h, fov, o.far || 520); sunlight(slot, e, c); c.shade = [slot, 1 - dark]; R.window(x, y, w, h, mood.sky); scene(s, c, e.inside ? v.truck : -1, o, v.truck); v.air = clamp((v.air || 0) + (!o.calm && (t.push || t.kick > 0) && t.v > 14 ? 1 : -1) * o.dt * 4, 0, 1); streaked = v.air > 0 && e.inside; if (streaked) lines(e, c, v.air, o.time || 0); if (e.inside) cab(e, v, o, w, h, fov);
        v.inside = e.inside;
        // The mirror shows who's behind. It's the only place to see them.
        if (v.mirror && e.inside) {
          var g = v.glass, back = pose(t, true), left = Math.max(x, Math.floor(g.x * ratio) - 1), high = Math.max(y, Math.floor(g.y * ratio) - 1), mw = Math.min(x + w, Math.ceil(g.r * ratio) + 1) - left, mh = Math.min(y + h, Math.ceil(g.b * ratio) + 1) - high;
          if (mw < 2 || mh < 2) return;
          R.through(g.pane, g.see, left, high, mw, mh, mood.sky);
          var mc = camera({ x: back.x - Math.sin(back.yaw) * 2.3, y: back.y + 1.9, z: back.z + Math.cos(back.yaw) * 2.3, yaw: back.yaw + Math.PI, pitch: -Math.atan(road.get('g', t.s)) * 0.8 - 0.06, roll: 0 }, mw, mh, 2 * Math.atan(Math.tan(0.21) * mh / (v.mirror.h * ratio)), 190, true); mc.wide = 1; mc.shade = c.shade;
          scene(s, mc, v.truck, { calm: o.calm, time: o.time, small: true, ghost: o.ghost }, v.truck); R.whole();
        }
      });
      R.gl.disable(R.gl.SCISSOR_TEST);
    }
    // One picture at any size, for sharing: the same scene from just behind the convoy
    function photo(s, o, w, h) {
      var was = [W, H, ratio], c = document.createElement('canvas'); c.width = w; c.height = h; size(w, h, 1);
      var t = s.trucks[o.truck], cam, back = Math.max(4, t.s - 10), side = 2.6, best = -1;
      // From whichever side has no other truck standing in front of the camera
      [[2.6, 10], [-2.6, 10], [2.6, 14], [-2.6, 14], [2.6, 7], [-2.6, 7]].forEach(function (c) { var room = Math.min.apply(null, s.trucks.map(function (q) { return q === t || q.out ? 9 : Math.min(9, Math.hypot(q.s - (t.s - c[1]) - 1, (q.x - t.x - c[0]) * 2)); })); if (room > best + 1 && t.s - c[1] >= 4) { best = room; side = c[0]; back = t.s - c[1]; } });
      road.at(back, at); var e = { x: at.x + Math.cos(at.th) * (t.x + side), y: at.y + 3.1, z: at.z + Math.sin(at.th) * (t.x + side) }, p = pose(t, true); e.yaw = Math.atan2(p.x - e.x, -(p.z - e.z)) + 0.046 * side; e.pitch = Math.max(-0.35, Math.min(0.3, Math.atan2(p.y + 1 - e.y, Math.hypot(p.x - e.x, p.z - e.z)) + 0.1)); e.roll = 0;
      settle(); seat = here; blend = 0; shown = [here]; shadows(s); lamps(s, o.truck); cam = camera(e, w, h, 0.72, 520); cam.wide = 2; sunlight(0, e, cam); cam.shade = [0, land.look.night ? 0 : 1]; R.window(0, 0, w, h, land.look.sky); scene(s, cam, -1, { calm: true, time: 0 }, o.truck); R.gl.disable(R.gl.SCISSOR_TEST); c.getContext('2d').drawImage(canvas, 0, 0); size(was[0], was[1], was[2]); return c;
    }
    // One truck on its own, for choosing. kind: its id. paint: as the rules have it. coat: its finish
    function portrait(kind, paint, coat, back, w, h) {
      var was = [W, H, ratio], c = document.createElement('canvas'), m = model({ kind: { id: kind }, paint: paint }), one = M.make(); c.width = w; c.height = h; size(w, h, 1);
      var e = { x: 5.9, y: 2.7, z: -6.6, yaw: 0, pitch: -0.185, roll: 0, near: 0.5 }; e.yaw = Math.atan2(-e.x, e.z); var cam = camera(e, w, h, 0.35 + (m.wheels[2][2] - 0.99) * 0.14, 60); cam.from = -1; cam.over = 1000; cam.thick = 0; cam.wide = 1.5 * h / 150;
      R.window(0, 0, w, h, back); R.night(false); solid(m.body); solid(m.wheel); R.solid([{ mesh: m.body, at: one, coat: coat }].concat(m.wheels.map(function (p) { return { mesh: m.wheel, at: M.pose(p[0], p[1], p[2], 0, 0, 0) }; })), cam);
      R.night(dark); R.gl.disable(R.gl.SCISSOR_TEST); c.getContext('2d').drawImage(canvas, 0, 0); size(was[0], was[1], was[2]); return c;
    }
    function size(w, h, r) { W = w; H = h; ratio = r; R.size(w, h, r); }
    return { stage: build, prepare: prepare, work: work, onto: onto, joined: function (which) { var p = places.filter(function (q) { return q !== here && (which === 'link' ? q.link : q.after); }).pop(); return !!p && p.done; }, where: function () { return { on: !here ? '' : here.link ? 'link' : here.after ? 'next' : 'stage', busy: !!job, shown: shown.length, places: places.map(function (p) { return p.stage.id; }), dark: dark, blend: blend }; }, tick: tick, event: event, draw: draw, size: size, photo: photo, portrait: portrait, ready: function (f) { R.ready = f; }, coats: function (list) { coats = list || []; }, land: function () { return land; }, herd: function () { return herd; }, count: function () { return [R.draws, R.triangles]; }, marks: function () { return { tracks: looks.reduce(function (a, l) { return a + (l && l.tracks ? l.tracks.to - l.tracks.from : 0); }, 0), shadows: shaded, lines: streaked }; }, clear: function () { fresh(); if (risks) risks.clouds.length = 0; }, lost: function () { return R.lost; } };
  }
  return { create: create };
})();
