// The rules of living through a year at camp: time, weather, cold, food, fire, building, and the people you bring home. No drawing, and no walking about.
//   WINTER_YEAR.make(number)   year.tick(dt, where) moves it on. where: { near: 'fire' | 'cabin' (or 'cabin2', 'cabin3') | 'tent' | 'jeep' | 'out', run: engine on, busy: 0 to 1 }
//   year.can(what), year.act(what)   everything you can do that costs or gives something. year.events is what happened since you last emptied it
// The page and the scripted players use exactly the same things here, so what the scripts find out is true of the game.
window.WINTER_YEAR = (function () {
  'use strict';
  var DAY = 720, DAYS = 20, HOUR = DAY / 24; // A day is 12 minutes, and a year is 20 days
  // Days of each season, and the months they run through: 0 is June
  var SEASONS = [{ name: 'Summer', from: 0, to: 6, m0: 0, m1: 3 }, { name: 'Fall', from: 6, to: 11, m0: 3, m1: 5.6 }, { name: 'Winter', from: 11, to: 17, m0: 5.6, m1: 9.3 }, { name: 'Spring', from: 17, to: 20, m0: 9.3, m1: 12 }];
  var WARMTH = [17, 21, 20, 14, 7, 0, -7, -11, -10, -4, 4, 11, 17]; // Degrees C in the afternoon, through the months
  var BED = 36; // How much the Jeep holds. A log is 1, a fuel can 2, and two meals or two pieces of cloth are 1
  var LOG = 40, KEEP = 14 * HOUR; // How long a log burns, and the most a fire can hold

  // What you can make. need: from the camp's store. work: seconds of doing it. at: which plot it stands on
  var MAKE = {
    windbreak: { name: 'Windbreak', need: { logs: 8 }, work: 14, says: 'The fire burns a third slower' },
    rack: { name: 'Smoke rack', need: { logs: 6 }, work: 12, says: 'Fresh food is smoked, so it keeps' },
    shed: { name: 'Woodshed', need: { logs: 12 }, work: 18, says: 'Room for 160 logs instead of 40' },
    bench: { name: 'Workbench', need: { logs: 6, scrap: 1 }, work: 12, says: 'For making things to wear and use' },
    cellar: { name: 'Root cellar', need: { logs: 14 }, work: 24, says: 'Fresh food goes off much more slowly' },
    cabin: { name: 'Cabin', need: { logs: 42, scrap: 4 }, work: 70, says: 'Four beds out of the cold, one of them yours, and a stove that needs few logs' },
    // More of the same. like: what it looks and works like
    rack2: { name: 'Second smoke rack', like: 'rack', after: 'rack', need: { logs: 9 }, work: 14, says: 'Smokes twice as much a day' },
    shed2: { name: 'Second woodshed', like: 'shed', after: 'shed', need: { logs: 20 }, work: 22, says: 'Room for 120 more logs' },
    cabin2: { name: 'Second cabin', like: 'cabin', after: 'cabin', need: { logs: 50, scrap: 3 }, work: 80, says: 'Four more beds, with their own stove' },
    cabin3: { name: 'Third cabin', like: 'cabin', after: 'cabin2', need: { logs: 60, scrap: 3 }, work: 90, says: 'Four more beds, with their own stove' },
    ruin1: { name: 'Old cabin', like: 'ruin', after: 'nothing', need: {}, work: 1, says: '' }, ruin2: { name: 'Old cabin', like: 'ruin', after: 'nothing', need: {}, work: 1, says: '' }, ruin3: { name: 'Old cabin', like: 'ruin', after: 'nothing', need: {}, work: 1, says: '' }, ruin4: { name: 'Old cabin', like: 'ruin', after: 'nothing', need: {}, work: 1, says: '' },
    shed3: { name: 'Third woodshed', like: 'shed', after: 'shed2', need: { logs: 30 }, work: 26, says: 'Room for 120 more logs' },
    snowshoes: { name: 'Snowshoes', need: { logs: 3, cloth: 1 }, work: 10, gear: true, after: 'bench', says: 'You stay near the top of the snow' },
    coat: { name: 'Winter coat', need: { cloth: 3 }, work: 14, gear: true, after: 'bench', says: 'You lose heat about half as fast' },
    sled: { name: 'Sled', need: { logs: 5, scrap: 1 }, work: 12, gear: true, after: 'bench', says: 'Pull it to carry three times as much on foot, or leave it with its load' },
    tarp: { name: 'Travel tent', need: { cloth: 3, logs: 2 }, work: 12, gear: true, after: 'bench', says: 'Goes in the Jeep, and keeps you alive through a night away' },
    chains: { name: 'Snow chains', need: { scrap: 5 }, work: 14, gear: true, after: 'bench', says: 'The Jeep pulls much harder in snow' }
  };
  // Everyone in the convoy who isn't you. on: the kind of country they're lost in. far: how far along its road
  var PEOPLE = [
    { id: 'cook', name: 'Marla', does: 'cook', on: 'valley', far: 0.38, paint: '#A3352A', cap: '#FBF6EA', cargo: { kept: 14, cloth: 1, scrap: 1 }, says: 'I’ve got beans, a chili pot and no idea where I am.' },
    { id: 'angler', name: 'Tuck', does: 'angler', on: 'water', far: 0.42, paint: '#5F8FA6', cap: '#E0A23A', cargo: { kept: 8, cloth: 2, scrap: 2 }, says: 'Best fishing I’ve ever been stranded at.' },
    { id: 'carpenter', name: 'Joss', does: 'carpenter', on: 'woods', far: 0.46, paint: '#6F8F72', cap: '#A9672F', cargo: { kept: 8, scrap: 4, cloth: 1 }, says: 'I heard the saw before I heard you. It’s my saw.' },
    { id: 'gardener', name: 'Wren', does: 'hand', on: 'lake', far: 0.5, paint: '#E0A23A', cap: '#6F8F72', cargo: { kept: 12, cloth: 2, scrap: 1 }, says: 'I brought seeds. Bit late, I know.' },
    { id: 'mechanic', name: 'Ozzie', does: 'hand', on: 'mine', far: 0.55, paint: '#3C5361', cap: '#A3352A', broken: true, cargo: { kept: 6, scrap: 9 }, says: 'It’s only the alternator. And the axle.' },
    { id: 'rigger', name: 'Bea', does: 'hand', on: 'canyon', far: 0.5, paint: '#8FA3AB', cap: '#E0A23A', cargo: { kept: 8, cloth: 4, scrap: 2 }, says: 'I had it under control. Mostly.' },
    { id: 'keeper', name: 'Sol', does: 'hand', on: 'slide', far: 0.45, paint: '#C98529', cap: '#22333F', cargo: { kept: 20, cloth: 1 }, says: 'The whole store’s in the back. Help yourself. I did.' },
    { id: 'skier', name: 'Pip', does: 'hand', on: 'snowy', far: 0.5, paint: '#FBF6EA', cap: '#A3352A', cargo: { kept: 6, cloth: 5 }, says: 'I came up here for the snow. I’d like to unsay that.' },
    { id: 'camper', name: 'Lou', does: 'hand', on: 'high', far: 0.4, paint: '#7F9058', cap: '#FBF6EA', cargo: { kept: 10, cloth: 2, scrap: 2 }, says: 'You’re the first person I’ve seen in ages. Tea?' }
  ];
  var JOBS = { wood: 'Cutting wood', food: 'Finding food', fire: 'Minding the fire', build: 'Building', rest: 'Resting' };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function make(number, set) {
    var rnd = window.WINTER_LAND ? window.WINTER_LAND.dice(number * 131 + 7) : dice(number * 131 + 7), Y = {
      number: number, t: 8 * HOUR, events: [], over: null, storm: 0, snowing: 0, month: 0, temp: 15, dark: 0, hour: 8, day: 0, season: 0, spared: -1,
      me: { warm: 1, full: 0.8, down: false, asleep: false, told: 0, pack: { logs: 0, fresh: 0, kept: 0, scrap: 0, cloth: 0, fuel: 0 }, gear: {} },
      store: { logs: 6, fresh: 0, kept: 12, scrap: 2, cloth: 0, fuel: 0 }, jeep: { fuel: 0.9, bed: { logs: 0, fresh: 0, kept: 0, scrap: 0, cloth: 0, fuel: 1 }, riders: [] },
      fire: { left: 4 * HOUR, grill: null }, rooms: {}, by: 'fire', built: {}, sites: [], crew: [], slide: 1, seen: {}, worst: null, count: { logs: 0, meals: 0, rescues: 0, fish: 0, saved: 0 }
    };
    Y.lost = PEOPLE.map(function (p) { return Object.assign({ home: false, aboard: false }, p, { cargo: Object.assign({}, p.cargo) }); });
    // Storms: one in fall, three in winter with a long one in the middle, one in spring. at: when it breaks. long: hours
    var S = Y.storms = [[8.3, 9], [11.6, 14], [13.4, 22], [15.6, 14], [18.1, 9]].map(function (s) { return { at: (s[0] + rnd() * 0.9) * DAY, long: s[1] * HOUR * (0.85 + rnd() * 0.3) }; });
    function tell(what, o) { Y.events.push(Object.assign({ what: what }, o)); if (Y.events.length > 60) Y.events.shift(); }

    // ---- The sky ----
    function sky() {
      Y.day = Math.floor(Y.t / DAY); Y.hour = Y.t % DAY / HOUR; var d = Y.t / DAY % DAYS, i = 0; while (i < 3 && d >= SEASONS[i].to) i++; var s = SEASONS[i]; if (i !== Y.season) { Y.season = i; tell('season', { name: s.name }); }
      Y.month = Math.min(11.999, s.m0 + (s.m1 - s.m0) * (d - s.from) / (s.to - s.from)); var m = Math.floor(Y.month), f = Y.month - m, high = WARMTH[m] + (WARMTH[m + 1] - WARMTH[m]) * f;
      var cold = clamp((14 - high) / 26, 0, 1), up = 5.3 + cold * 2.5, down = 21.2 - cold * 3.6; Y.up = up; Y.down = down; Y.dark = 1 - clamp((Y.hour - up + 0.6) / 1.2, 0, 1) * clamp((down + 0.6 - Y.hour) / 1.2, 0, 1);
      Y.storm = 0; Y.coming = null; S.forEach(function (q) { var a = (Y.t - q.at) / (2 * HOUR), b = (q.at + q.long - Y.t) / (2 * HOUR); Y.storm = Math.max(Y.storm, clamp(Math.min(a, b), 0, 1)); if (Y.t < q.at && q.at - Y.t < 7 * HOUR) Y.coming = q.at - Y.t; }); if (Y.coming && !Y.warned) { Y.warned = true; tell('storm soon'); } if (!Y.coming) Y.warned = false;
      Y.snowing = high - 4 < 3 ? Y.storm : 0; Y.temp = high - Y.dark * 8 - Y.storm * 7;
    }

    // ---- How cold it is for one person ----
    function chill(near, run) { // How fast warmth goes, or comes back if it's below 0. A second
      var c = clamp((9 - Y.temp) / 28, 0, 1.25), lit = Y.fire.left > 0, room = Y.rooms[near];
      if (room) return room.left > 0 ? -0.016 : c * 0.0006; if (near === 'pitched') return c * 0.0013;
      if (near === 'fire' && lit) return -0.02 + c * 0.006;
      if (near === 'jeep') return run && Y.jeep.fuel > 0 ? -0.009 : c * 0.0012;
      if (near === 'tent') return lit ? -0.004 + c * 0.0068 : c * 0.0015;
      return c > 0.02 ? c * 0.0023 : -0.004;
    }
    // An open fire eats wood in the cold, and in a wind. A stove hardly minds
    function burning(by) { return Y.rooms[by] ? 0.335 * (1 + Y.storm * 0.1) : (Y.built.windbreak ? 0.67 : 1) * (1 + Y.storm * 1.3) * (1 + clamp((3 - Y.temp) / 18, 0, 1) * 0.8); }
    // The campfire, or a cabin's stove. Y.by is the one you're at
    function hearth(by) { return Y.rooms[by || Y.by] || Y.fire; } function hearths() { return ['fire'].concat(Object.keys(Y.rooms)); }
    function using() { return hearths().reduce(function (n, k) { return n + (hearth(k).left > 0 ? burning(k) : 0); }, 0); }
    function called(by) { return by === 'fire' ? 'fire' : by === 'cabin' ? 'stove' : 'stove in the ' + MAKE[by].name.toLowerCase(); }
    // How many of a building there are, copies and all
    function has(id) { return Object.keys(Y.built).filter(function (k) { return Y.built[k] && (k === id || (MAKE[k] && MAKE[k].like === id)); }).length; }
    // Beds: four in each cabin, handed out in the order people came. The first is yours
    function bunks() {
      var taken = {}; Object.keys(Y.built).forEach(function (k) { if (Y.built[k] && /^(cabin|ruin)$/.test(MAKE[k].like || k) && !Y.rooms[k]) Y.rooms[k] = { left: 0, grill: null }; }); if (Y.built.cabin) { Y.me.bed = ['cabin', 0]; taken['cabin0'] = 1; }
      Y.crew.forEach(function (c) { if (c.bed) taken[c.bed.join('')] = 1; }); Y.crew.forEach(function (c) { if (c.bed) return; ['cabin', 'cabin2', 'cabin3'].some(function (k) { if (!Y.built[k]) return false; for (var i = 0; i < 4; i++) if (!taken[k + i]) { c.bed = [k, i]; taken[k + i] = 1; return true; } return false; }); });
    }

    function tick(dt, at) {
      if (Y.over) return; if (Y.built.cabin && !Y.rooms.cabin) bunks(); Y.t += dt; sky(); var me = Y.me, W = Y.store, winter = Y.month > 5 && Y.month < 9.6;
      hearths().forEach(function (k) {
        var H = hearth(k), was = H.left; H.left = Math.max(0, was - dt * burning(k)); var rested = k === 'fire' && resting(), o = { where: k, called: called(k), name: rested }; if (was > 0 && !H.left) tell(rested ? 'fire rests' : 'fire out', o); if (was > LOG * (k === 'fire' ? 1.2 : 0.6) && H.left <= LOG * (k === 'fire' ? 1.2 : 0.6) && !rested) tell('fire low', o);
        var g = H.grill; if (g) { if (H.left > 0) g.t += dt; if (!g.told && g.t > 8) { g.told = 1; tell('cooked', o); } if (g.told === 1 && g.t > 20) { g.told = 2; tell('burnt', o); } }
      });

      // You
      if (!me.down) {
        me.full = Math.max(0, me.full - dt / (DAY * 0.96) * (1 + (at.busy || 0) * 0.25) * (me.asleep ? 0.6 : 1)); var c = chill(at.near, at.run); if (c > 0) c *= (me.gear.coat ? 0.52 : 1) * (me.full < 0.02 ? 1.7 : me.full < 0.2 ? 1.25 : 1); c = Math.min(c, 0.0033); /* never less than three minutes from the first warning to the last */ me.warm = clamp(me.warm - c * dt, 0, 1); if (me.full <= 0) me.warm = Math.min(me.warm, Math.max(0, (me.starved = (me.starved || 0) + dt, 1 - me.starved / (DAY * 1.6)))); else me.starved = Math.max(0, (me.starved || 0) - dt * 4);
        // Four warnings: your breath, then your hands, then your legs, then you're down
        var step = me.warm < 0.18 ? 3 : me.warm < 0.4 ? 2 : me.warm < 0.65 ? 1 : 0; if (step > me.told) { tell('cold', { step: step }); if (step === 1) me.since = Y.t; } if (step < me.told && me.warm > [0.7, 0.7, 0.46, 0.24][me.told]) me.told = step; me.told = Math.max(me.told, step);
        if (me.full < 0.2 && !me.hungry) { me.hungry = true; tell('hungry'); } if (me.full > 0.3) me.hungry = false;
        if (me.warm <= 0) { me.down = true; me.asleep = false; var gave = Y.t - (me.since || 0); if (Y.worst === null || gave < Y.worst) Y.worst = gave; tell('down'); }
      }
      camp(dt, winter);
      if (me.down && at.fetch !== undefined) fetch(at.fetch);
      if (Y.t >= DAYS * DAY && !Y.made) { Y.made = true; tell('year'); }
    }

    // In mild weather whoever minds the fire lets it go out between meals, to save wood. Gives their name while that's so
    function resting() { var c = Y.crew.filter(function (q) { return q.job === 'fire' && !q.poorly; })[0]; return c && Y.temp > 7 && !mealtime() && !(Y.built.rack && Y.store.fresh >= 1) ? c.name : null; }
    function mealtime() { return (Y.hour > 6.5 && Y.hour < 8.7) || (Y.hour > 17 && Y.hour < 20.5); }
    // What camp used and what came in, today and yesterday, so nothing disappears without a word
    function book(k, n) { Y.today = Y.today || {}; Y.today[k] = (Y.today[k] || 0) + n; Y.night = Y.night || {}; Y.night[k] = (Y.night[k] || 0) + n; }

    // ---- Everyone at camp ----
    var MEALS = [8, 18], team = null;
    function camp(dt, winter) {
      var W = Y.store, before = (Y.t - dt) % DAY / HOUR, h = Y.hour, days = (W.fresh + W.kept) / Math.max(1, (Y.crew.length + 1) * 2), passed = function (x) { return before < x && h >= x || before > h && (x > before || x <= h); };
      if (passed(0.01)) { var lost = Math.floor(W.fresh * (Y.temp < -2 ? 0.05 : Y.built.cellar ? 0.15 : 0.5)); W.fresh -= lost; if (lost > 1) tell('spoiled', { n: lost }); }
      if (passed(0.02)) { Y.yesterday = Y.today || {}; Y.today = {}; } if (passed(19)) Y.night = {}; if (passed(9) && Y.crew.length && days < 2) tell('food short', { days: days }); if (passed(Math.max(8.05, Y.up + 0.3))) tell('morning', { night: Y.night || {} });
      // The rack smokes what's fresh, a bit at a time, and takes a little wood for it
      if (Y.built.rack && W.fresh >= 1 && (Y.chips > 0 || W.logs >= 1)) { Y.smoke = (Y.smoke || 0) + dt / DAY * 14 * has('rack'); if (Y.smoke >= 1) { Y.smoke -= 1; W.fresh -= 1; W.kept += 1; if (!(Y.chips > 0)) { W.logs -= 1; book('burned', 1); Y.chips = 6; } Y.chips--; } }
      if (passed(MEALS[0]) || passed(MEALS[1])) Y.crew.forEach(function (c) { if (c.has && c.has.fresh >= 1 && Math.hypot(c.x, c.z) > 60) { c.has.fresh -= 1; c.hungry = 0; return; } /* out fishing, they eat what they catch */ if (W.fresh >= 1) { W.fresh -= 1; book('ate', 1); } else if (W.kept >= 1) { W.kept -= 1; book('ate', 1); } else { c.hungry++; if (c.hungry === 2) tell('crew hungry', { name: c.name }); return; } c.hungry = 0; });
      var cook = Y.crew.some(function (c) { return c.job === 'fire' && !c.poorly; });
      Y.crew.forEach(function (c) {
        var lit = Y.fire.left > 0 || (c.bed ? Y.rooms[c.bed[0]].left > 0 : hearths().some(function (k) { return hearth(k).left > 0; })), chilly = Y.temp < 2 && !lit; var tents = (!c.bed || c.hide === 'truck') && Y.temp < -3; c.cold = clamp(c.cold + (chilly ? dt * clamp((2 - Y.temp) / 16, 0.2, 1.4) : tents && (Y.dark > 0.5 || Y.storm > 0.5) ? dt * (c.hide === 'truck' ? 0.3 : 0.62) : -dt * (tents ? 0.45 : 1.5)), 0, 14 * HOUR);
        if (!c.poorly && (c.cold > 11 * HOUR || c.hungry >= 5)) { c.poorly = true; tell('poorly', { name: c.name, why: c.hungry >= 5 ? 'food' : 'cold' }); } else if (c.poorly && c.cold < 5 * HOUR && c.hungry === 0) { c.poorly = false; tell('better', { name: c.name }); }
      });
      if (team) team.step(dt); // where everyone is, and what they're carrying: crew.js
    }
    // What someone is doing this minute, or why they've stopped
    function doing(c) { return team ? team.doing(c) : JOBS[c.job]; }
    function room() { return 40 + 120 * has('shed'); }
    // Building. Any number of things can be under way, each with its own logs set aside and its own place. At each one it's the number of people that counts,
    // whoever they are, and each one more makes it quicker: 1.8 times as fast for two, 2.5 for three
    function site(id) { return Y.sites.filter(function (m) { return m.id === id; })[0] || null; }
    function builders(id) { return Y.crew.filter(function (c) { return c.act && c.act.do === 'build' && c.act.id === id; }).length + (Y.mine && Y.mine.id === id && Y.t - Y.mine.t < 3.5 ? 1 : 0); }
    function quicker(n) { return Math.pow(Math.max(1, n), 0.85); }
    function lend(s, skill, id) { var n = Math.max(1, builders(id)); work(s * skill * quicker(n) / n, id); }
    function work(s, id) { var m = site(id); if (!m) return; m.left -= s; if (m.left <= 0) { Y.sites = Y.sites.filter(function (q) { return q !== m; }); if (MAKE[id].gear) Y.me.gear[id] = true; else Y.built[id] = true; bunks(); tell('made', { id: id, name: MAKE[id].name }); } }

    // Someone standing at camp can come and get you, once a season, if they can reach you along packed snow. near: how far you are from any (or from camp)
    function fetch(near) {
      var me = Y.me, who = Y.crew.filter(function (c) { return !c.poorly; })[0]; if (who && near < 60 && Y.spared !== Y.day - Y.day % 1 && Y.fetched !== Y.season) {
        Y.fetched = Y.season; Y.count.saved++; me.down = false; me.warm = 0.55; me.full = Math.max(me.full, 0.35); me.starved = 0; me.told = 1; var on = (24 + 7.5 - Y.hour) % 24 * HOUR; for (var i = 0; i < on; i += 5) { Y.t += 5; sky(); hearths().forEach(function (k) { hearth(k).left = Math.max(0, hearth(k).left - 5 * burning(k)); }); camp(5, Y.month > 5 && Y.month < 9.6); } tell('fetched', { name: who.name });
      } else { Y.over = { day: Y.day + 1, why: me.starved > DAY ? 'food' : 'cold', near: near, alone: !who, used: Y.fetched === Y.season }; tell('over'); }
    }

    // ---- Things you do ----
    function weight(p) { return p.logs + p.scrap + p.fuel * 2 + (p.fresh + p.kept) * 0.5 + p.cloth * 0.5; }
    function space(p) { return (p === Y.me.pack ? (Y.me.gear.sled && !(Y.sled && !Y.sled.on) ? 21 : 7) : Y.sled && p === Y.sled.bed ? 21 : BED - (Y.pitch && Y.pitch.at === 'jeep' ? 3 : 0)) - weight(p); }
    function take(p, what, n) { var each = { fresh: 0.5, kept: 0.5, cloth: 0.5, fuel: 2 }[what] || 1, k = Math.min(n, Math.floor(space(p) / each + 0.001)); k = Math.max(0, k); p[what] += k; return k; }
    function pour(from, to) { var n = 0; Object.keys(from).forEach(function (k) { var v = from[k]; if (k === 'logs' && to === Y.store) v = Math.min(v, Math.max(0, room() - to.logs)); if (to !== Y.store) v = take(to, k, v); else to[k] += v; from[k] -= v; n += v; }); return n; }
    function stocked(id) { var m = MAKE[id]; return Object.keys(m.need).every(function (k) { return Y.store[k] >= m.need[k]; }); }
    function open(id) { var m = MAKE[id]; return !(m.gear ? Y.me.gear[id] : Y.built[id]) && (!m.after || Y.built[m.after]) && !site(id); }
    // What's at hand: your pack, then the Jeep if it's beside you and you're away from camp, and otherwise the stores. by: 1 to leave your own packed meals alone at camp
    function hand(k, by) { return (Y.away ? [Y.me.pack, Y.beside ? Y.jeep.bed : null] : by ? [Y.store] : [Y.me.pack, Y.store]).filter(function (p) { return p && p[k] >= 1; })[0] || null; } Y.hand = hand;
    // What you packed for a trip stays in the Jeep when the rest is unloaded. It never counts more than is really there
    function trip() { var t = Y.jeep.trip || (Y.jeep.trip = {}), B = Y.jeep.bed; Object.keys(B).forEach(function (k) { t[k] = Math.min(t[k] || 0, B[k]); }); return t; }
    Y.packing = function (k, n) { var B = Y.jeep.bed, t = trip(), W = Y.store, m; if (k === 'tarp') { if (!Y.pitch || Y.pitch.at === 'up') return; if (n > 0 && space(B) < 3) return; Y.pitch.at = n > 0 ? 'jeep' : 'camp'; return; } if (n > 0) { m = take(B, k, Math.min(n, Math.floor(W[k]))); W[k] -= m; t[k] += m; } else { m = Math.min(-n, Math.floor(B[k])); if (k === 'logs') m = Math.min(m, Math.max(0, room() - W.logs)); B[k] -= m; W[k] += m; trip(); } return m; }; Y.trip = trip;
    // ---- What others left behind ----
    Y.seed = function (list) { if (!Y.finds) Y.finds = {}; list.forEach(function (f) { if (!Y.finds[f.id]) Y.finds[f.id] = { known: false, open: false, goods: Object.assign({ logs: 0, fresh: 0, kept: 0, scrap: 0, cloth: 0, fuel: 0 }, f.goods) }; }); Y.sites2 = null; };
    Y.know = function (id) { var f = Y.finds && Y.finds[id]; if (!f || f.known) return false; f.known = true; return true; };
    Y.openUp = function (id) { var f = Y.finds[id]; if (f.open) return; f.open = f.known = true; Y.count.finds = (Y.count.finds || 0) + 1; tell('opened', { id: id }); };
    Y.takeFrom = function (id, jeep) { return pour(Y.finds[id].goods, jeep ? Y.jeep.bed : Y.me.pack); };
    // An old cabin, mended with what you've brought: 10 logs and 2 scrap, from your pack or the Jeep beside you
    var ROOF = { logs: 10, scrap: 2 }; function haul() { var o = {}; Object.keys(ROOF).forEach(function (k) { o[k] = Y.me.pack[k] + (Y.beside ? Y.jeep.bed[k] : 0); }); return o; }
    Y.roofable = function (id) { var h = haul(), f = Y.finds[id]; return !!f.roof || (h.logs >= ROOF.logs && h.scrap >= ROOF.scrap); };
    Y.roof = function (id, s) { var f = Y.finds[id]; if (Y.built[id]) return false; if (!f.roof) { if (!Y.roofable(id)) return false; Object.keys(ROOF).forEach(function (k) { var a = Math.min(ROOF[k], Y.me.pack[k]); Y.me.pack[k] -= a; if (ROOF[k] > a) Y.jeep.bed[k] -= ROOF[k] - a; }); trip(); f.roof = { left: 26, work: 26 }; } f.roof.left -= s; if (f.roof.left <= 0) { Y.built[id] = true; f.roof = null; bunks(); Y.count.roofs = (Y.count.roofs || 0) + 1; tell('roofed', { id: id }); } return true; };
    var DO = {
      stoke: [function () { return hearth().left < KEEP - LOG * 0.5 && !!hand('logs'); }, function () { var H = hearth(); hand('logs').logs--; if (H.left <= 0) tell('lit', { where: Y.by }); H.left = Math.min(KEEP, H.left + LOG); }],
      cook: [function () { var H = hearth(); return !H.grill && H.left > 0 && !!(hand('fresh', 1) || hand('kept', 1)); }, function () { var k = hand('fresh', 1) ? 'fresh' : 'kept'; hand(k, 1)[k]--; hearth().grill = { t: 0, of: k }; }],
      serve: [function () { var H = hearth(); return !!H.grill && H.grill.t > 3; }, function () { var H = hearth(), g = H.grill; H.grill = null; var ok = g.t > 8 && g.t < 20; eat(ok ? 0.62 : 0.34, ok ? 0.16 : 0.03); tell('ate', { how: g.t <= 8 ? 'raw' : ok ? 'good' : 'burnt' }); }],
      snack: [function () { return Y.me.pack.fresh + Y.me.pack.kept >= 1 || (!!Y.beside && Y.jeep.bed.fresh + Y.jeep.bed.kept >= 1); }, function () { var p = Y.me.pack.fresh + Y.me.pack.kept >= 1 ? Y.me.pack : Y.jeep.bed; if (p.fresh >= 1) p.fresh--; else p.kept--; trip(); eat(0.38, 0); tell('ate', { how: 'cold' }); }],
      lunch: [function () { return Y.store.kept >= 1 && Y.me.pack.kept < 2 && space(Y.me.pack) >= 0.5; }, function () { Y.store.kept--; Y.me.pack.kept++; }],
      unload: [function () { return goods() > 0; }, function () { put(Y.store); }],
      unbed: [function () { return weight(Y.jeep.bed) - weight(trip()) - Math.max(0, Math.min(1, Y.jeep.bed.fuel - trip().fuel)) * 2 > 0 || Y.jeep.riders.length > 0; }, function () { var t = trip(), extra = {}; Object.keys(Y.jeep.bed).forEach(function (k) { extra[k] = Y.jeep.bed[k] - t[k]; Y.jeep.bed[k] = t[k]; }); pour(extra, Y.store); Object.keys(extra).forEach(function (k) { Y.jeep.bed[k] += extra[k]; }); spare(); Y.jeep.riders.splice(0).forEach(function (id) { arrive(id); }); }],
      // The sled. Y.sled is { on: whether you have its rope, x, z, turn, bed: what was left on it }. The scripted years have no Y.sled, and always pull it
      drop: [function () { return !!Y.sled && Y.sled.on; }, function () { Y.sled.on = false; put(Y.sled.bed); }],
      rope: [function () { return !!Y.sled && !Y.sled.on; }, function () { Y.sled.on = true; Object.keys(Y.sled.bed).forEach(function (k) { Y.me.pack[k] += Y.sled.bed[k]; Y.sled.bed[k] = 0; }); }],
      heap: [function () { return !!Y.sled && !Y.sled.on && goods() > 0 && space(Y.sled.bed) > 0; }, function () { put(Y.sled.bed); }],
      grab: [function () { return !!Y.sled && !Y.sled.on && weight(Y.sled.bed) > 0 && space(Y.me.pack) >= 1; }, function () { var b = Y.sled.bed; ['fuel', 'logs', 'scrap', 'cloth', 'fresh', 'kept'].some(function (k) { if (b[k] <= 0) return false; b[k] -= take(Y.me.pack, k, k === 'logs' ? 3 : k === 'fuel' ? 1 : b[k]); return true; }); }],
      clear: [function () { return !!Y.sled && !Y.sled.on && weight(Y.sled.bed) > 0; }, function () { pour(Y.sled.bed, Y.store); }],
      load: [function () { return goods() > 0 && space(Y.jeep.bed) > 0; }, function () { put(Y.jeep.bed); }],
      fill: [function () { return Y.jeep.fuel < 0.7 && !!canFrom(); }, function () { var from = canFrom(); from.fuel--; Y.jeep.fuel = Math.min(1, Y.jeep.fuel + 0.4); if (Y.jeep.home !== false) spare(); }],
      jerry: [function () { return Y.store.fuel >= 1 && Y.me.pack.fuel < 1 && space(Y.me.pack) >= 2; }, function () { Y.store.fuel--; Y.me.pack.fuel++; }],
      tree: [function () { return space(Y.me.pack) >= 1; }, function () { var n = take(Y.me.pack, 'logs', 3); Y.count.logs += n; return n; }],
      fish: [function () { return space(Y.me.pack) >= 0.5 && biting() > 0; }, function () { Y.count.fish++; Y.caught = { day: Y.day, n: (Y.caught && Y.caught.day === Y.day ? Y.caught.n : 0) + 1 }; return take(Y.me.pack, 'fresh', 1); }],
      pick: [function () { return space(Y.me.pack) >= 0.5 && Y.month < 5; }, function () { return take(Y.me.pack, 'fresh', 2); }],
      dig: [function () { return Y.slide > 0; }, function () { Y.slide = Math.max(0, Y.slide - 0.25); if (!Y.slide) tell('road clear'); }]
    };
    // Fuel comes out of the can in your hands first, then one at camp if the Jeep is there, then the spare on the back
    function canFrom() { return [Y.me.pack, Y.jeep.home === false ? null : Y.store, Y.jeep.bed].filter(function (p) { return p && p.fuel >= 1; })[0] || null; }
    // One can always rides on the back of the Jeep
    function spare() { if (Y.jeep.bed.fuel < 1 && Y.store.fuel >= 1) { Y.store.fuel--; Y.jeep.bed.fuel++; } }
    // A lost truck has a can you can carry off on foot, if you've run dry
    Y.takeCan = function (id) { var p = Y.lost.filter(function (q) { return q.id === id; })[0]; if (!p || p.home || p.aboard || p.noCan || space(Y.me.pack) < 2) return false; p.noCan = true; Y.me.pack.fuel++; return true; };
    // Meals you've packed to eat stay with you when you put everything else away
    function goods() { return weight(Y.me.pack) - Math.min(2, Y.me.pack.kept) * 0.5; }
    function put(to) { var k = Math.min(2, Y.me.pack.kept); Y.me.pack.kept -= k; pour(Y.me.pack, to); Y.me.pack.kept += k; }
    // The pool only gives so many a day, and few under the ice
    function biting() { return (Y.month > 5.4 && Y.month < 9.8 ? 3 : 7) - (Y.caught && Y.caught.day === Y.day ? Y.caught.n : 0); }
    function eat(f, w) { Y.count.meals++; Y.me.full = Math.min(1, Y.me.full + f); Y.me.warm = Math.min(1, Y.me.warm + w); }
    function arrive(id, cargo) { var p = Y.lost.filter(function (q) { return q.id === id; })[0]; if (!p || p.home) return; p.home = true; p.aboard = false; Y.count.rescues++; Y.crew.push({ id: id, name: p.name, does: p.does, job: p.does === 'cook' ? 'fire' : p.does === 'angler' ? 'food' : 'wood', hungry: 0, cold: 0, poorly: false, slot: Y.crew.length, has: {} }); bunks(); tell('home', { name: p.name, cargo: cargo }); }
    // Help someone into the Jeep, with what their truck was carrying
    Y.board = function (id) { var p = Y.lost.filter(function (q) { return q.id === id; })[0]; if (!p || p.home || p.aboard || Y.jeep.riders.length >= 3) return false; p.aboard = true; Y.jeep.riders.push(id); var B = Y.jeep.bed; Object.keys(p.cargo).forEach(function (k) { B[k] += p.cargo[k]; }); if (!p.noCan) B.fuel += 1; p.cargo = {}; tell('found', { name: p.name, says: p.says }); return true; };
    Y.start = function (id) { if (!open(id) || !stocked(id)) return false; Object.keys(MAKE[id].need).forEach(function (k) { Y.store[k] -= MAKE[id].need[k]; }); Y.sites.push({ id: id, left: MAKE[id].work, work: MAKE[id].work }); tell('started', { id: id, name: MAKE[id].name }); return true; };
    Y.biting = biting; Y.resting = resting; Y.doing = doing; Y.builders = builders; Y.quicker = quicker; Y.lend = lend; Y.site = site; Y.work = function (s, id) { id = id || (Y.sites[0] && Y.sites[0].id); Y.mine = { t: Y.t, id: id }; lend(s, 1, id); }; Y.tell = tell; Y.book = book; Y.arrive = arrive; Y.team = function () { return team; }; Y.settle = function (F) { team = window.WINTER_CREW.make(Y, F); return team; }; Y.stocked = stocked; Y.open = open; Y.can = function (k) { return !Y.over && !Y.me.down && DO[k][0](); }; Y.act = function (k) { if (!Y.can(k)) return false; var r = DO[k][1](); return r === undefined ? true : r; };
    Y.job = function (id, job) { var c = Y.crew.filter(function (q) { return q.id === id; })[0]; if (c && JOBS[job] && c.job !== job) { c.job = job; if (team) team.told(c); } };
    // Driving burns fuel by the metre, more so in snow. Sitting with the engine on burns a little
    Y.burn = function (metres, snow, dt) { Y.jeep.fuel = Math.max(0, Y.jeep.fuel - metres / 13000 * (1 + clamp(snow, 0, 1) * 1.3) - dt * 0.000045); };
    Y.tick = tick; Y.chill = chill; Y.room = room; Y.space = space; Y.weight = weight; Y.sky = sky; Y.burning = burning; Y.using = using; Y.hearth = hearth; Y.hearths = hearths; Y.called = called; Y.has = has; Y.bunks = bunks; Y.settle(window.WINTER_WAYS.plain(number, Y)); sky(); Y.events.length = 0; return Y;
  }
  function dice(seed) { return function () { seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  return { make: make, DAY: DAY, DAYS: DAYS, HOUR: HOUR, SEASONS: SEASONS, MAKE: MAKE, PEOPLE: PEOPLE, JOBS: JOBS, LOG: LOG, KEEP: KEEP };
})();
