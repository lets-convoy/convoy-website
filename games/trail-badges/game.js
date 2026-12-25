// Trail Badges: screens and input. The rules are in sim.js, the computer players in bot.js, what a player may see in crew.js
// and the pictures in draw.js. The table is drawn only from a view (crew.js), for a game on this device or one online.
(function () {
  'use strict';
  var SIM = window.BADGES_SIM, BOT = window.BADGES_BOT, CREW = window.BADGES_CREW, D = window.BADGES_DRAW, SOUND = window.BADGES_SOUND, CARDS = SIM.CARDS;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), touch = window.matchMedia('(hover: none) and (pointer: coarse)');
  // state: menu, playing, paused, pass (waiting for the next person to take the device) or over.
  // g is the game on this device. seats: who runs each place, null for a person here, or the computer's plan.
  var state = 'menu', g = null, seats = [], names = [], seat = 0, v = null, picking = null, open = null, told = {}, tips = [], tipLeft = 0, shownRound = 0, roundAt = 0, endedAt = 0;
  var COMPUTERS = [['Dusty', 'ranger'], ['Juniper', 'builder'], ['Moss', 'rowdy']];
  var memory = {};
  function load(key) { try { var x = localStorage.getItem('trail-badges-' + key); if (x !== null) return x; } catch (e) {} return memory[key]; }
  function save(key, x) { memory[key] = x; try { localStorage.setItem('trail-badges-' + key, x); } catch (e) {} }

  function el(tag, cls, words) { var e = document.createElement(tag); if (cls) e.className = cls; if (words !== undefined) e.textContent = words; return e; }
  function img(src, cls) { var i = el('img', cls); i.src = src; i.alt = ''; return i; }
  function text(id, words) { if ($(id).textContent !== String(words)) $(id).textContent = words; }
  function list(words) { return words.length < 3 ? words.join(' and ') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }

  var DROP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2Q20 12 19 16a7 7 0 0 1-14 0Q4 12 12 2Z"/></svg>';
  var WOOD = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#D9A86A"/><circle cx="12" cy="12" r="4" fill="#6E4524"/></svg>';
  var ROCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#C9CDD0" d="M1 21 5 8l9-5 9 11-2 7Z"/></svg>';
  function costOf(id, price) {
    var c = el('span', 'cost'); c.innerHTML = DROP; c.appendChild(document.createTextNode(price));
    if (CARDS[id].wood) { var w = el('span', 'more'); w.innerHTML = (CARDS[id].wood > 1 ? CARDS[id].wood : '') + WOOD + (CARDS[id].rock > 1 ? CARDS[id].rock : '') + ROCK; c.appendChild(w); }
    return c;
  }
  function words(id) { var c = CARDS[id]; return c.text || (c.kind === 'fuel' ? '+' + c.fuel + ' fuel.' : c.kind === 'badge' ? c.points + (c.points > 1 ? ' points.' : ' point.') : ''); }
  // A few words for the bottom of a card in a small hand.
  var GIST = { hatchet: 'wood, fuel', prybar: 'rock, fuel', spotter: '+2 cards', helper: 'no truck', firewood: '+2 wood', crusher: '+2 rock', kitchen: 'more cards', supply: 'trade', winch: '+fuel', towrope: 'again', lights: 'card, fuel', shortcut: 'cheaper', tuneup: 'thin out', skirun: '+3 fuel', flare: 'guard', radio: 'guard', weeds: 'obstacle', elk: 'obstacle', mudpit: 'obstacle', mud: 'useless' };
  function gist(id) { var c = CARDS[id]; return c.kind === 'fuel' ? '+' + c.fuel + ' fuel' : c.kind === 'badge' ? c.points + (c.points > 1 ? ' points' : ' point') : GIST[id]; }

  // ---------- Screens ----------

  var ROW = ['again', 'helper', 'two', 'three', 'four', 'together', 'restart', 'leave', 'games'];
  function show(title, note, buttons, part) {
    text('title', title); text('note', note);
    ROW.forEach(function (id) { $(id).hidden = !buttons[id]; if (buttons[id] && id !== 'games') text(id, buttons[id]); });
    $('room').hidden = part !== 'choose' && part !== 'lobby'; $('share').hidden = part !== 'over'; $('keys').hidden = !!part;
    $('panel').hidden = false; $('panel').scrollTop = 0; closeSheet();
    var first = ROW.filter(function (id) { return !$(id).hidden; })[0]; if (first) $(first).focus({ preventScroll: true });
  }
  function menu() {
    state = 'menu'; g = null; v = null; root.className = 'menu'; hideTip(); tips = []; lastJobs = 0; dealt = 0;
    show('Trail Badges', 'Start with a few jerry cans and a hatchet. Send three trucks to work, buy better cards, and carry home the most badges of honor.', { again: 'Play', helper: 'Pass and play', games: true });
    background();
  }
  function passMenu() { show('Pass and play', 'One device, passed around. How many people?', { two: '2 people', three: '3 people', four: '4 people', leave: 'Back' }); }

  // people: how many at this device. A table has at least three, filled with computer players.
  function begin(people) {
    var seed = Math.floor(Math.random() * 4294967296) || 1, table = Math.max(3, people), first = !load('played');
    g = new SIM.Game({ seed: seed, players: table, market: first ? SIM.FIRST : undefined });
    seats = []; names = [];
    var attacks = g.market.some(function (id) { return CARDS[id].attack; });
    for (var i = 0; i < table; i++) {
      var c = COMPUTERS[i - people];
      // The third computer player likes obstacles, so it only sits down where there are some.
      seats.push(i < people ? null : i - people === 1 && attacks ? 'rowdy' : c[1]);
      names.push(i < people ? (people === 1 ? 'You' : 'Player ' + (i + 1)) : c[0]);
    }
    people = people || 1; told = {}; tips = []; picking = null; shownRound = 0; root.className = '';
    seat = 0; save('played', '1'); state = 'playing'; $('panel').hidden = true; background();
    if (people > 1) handOver(); else { render(); round(); }
  }
  function humans() { return seats.filter(function (s) { return s === null; }).length; }
  // Pass and play: nobody's cards show until they say it's them.
  function handOver() {
    state = 'pass'; render(); root.classList.add('hidden-hand'); hideTip();
    show('Pass to ' + names[seat], 'Round ' + g.round + '. No peeking at each other’s cards.', { again: 'I’m ' + names[seat], leave: 'Menu' });
  }
  function takeSeat() { state = 'playing'; root.classList.remove('hidden-hand'); $('panel').hidden = true; picking = null; tips = []; hideTip(); shownRound = 0; render(); round(); }
  function pause() {
    if (state !== 'playing') return;
    state = 'paused'; show('Paused', 'Round ' + v.round + '. You have ' + pointsWord(v.players[seat].points) + '.', { again: 'Keep playing', restart: 'Start over', leave: 'Menu' });
  }
  function resume() { state = 'playing'; $('panel').hidden = true; }
  function pointsWord(n) { return n + (n === 1 ? ' point' : ' points'); }

  function finish() {
    state = 'over'; endedAt = performance.now(); v = CREW.view(g, seat, names);
    var order = v.players.map(function (p, i) { return i; }).sort(function (a, b) { return v.players[b].points - v.players[a].points || v.players[a].cards - v.players[b].cards; });
    var me = humans() === 1 ? 0 : -1, won = v.winners.indexOf(me) >= 0;
    var title = v.winners.length > 1 ? 'A shared trail' : me >= 0 && won ? 'You win!' : names[v.winners[0]] + (me >= 0 ? ' got there first' : ' wins!');
    var note = order.map(function (i) { return names[i] + ': ' + pointsWord(v.players[i].points) + ', ' + v.players[i].cards + ' cards'; }).join('\n');
    hideTip(); render(); show(title, note, { again: 'Play again', leave: 'Menu' });
    if (me >= 0) (won ? SOUND.won : SOUND.lost)(); else SOUND.won();
  }

  // ---------- The table ----------

  function render() {
    v = CREW.view(g, seat, names);
    var me = v.me;
    text('round-n', v.round); text('fuel', me.fuel); text('wood', me.wood); text('rock', me.rock); text('buys', me.buys);
    players(); trucks(); market(); hand();
    var more = me.no.some(function (n) { return !n; });
    $('end').classList.toggle('ready', !more && !Object.keys(v.can).some(function (id) { return v.can[id] && CARDS[id].cost > 0; }));
    $('end').disabled = state === 'over';
    var top = $('market').getBoundingClientRect().top; root.style.setProperty('--tip', Math.round(top + 2) + 'px');
    if (open) openSheet(open);
  }
  function players() {
    var box = $('players'); box.textContent = '';
    var order = v.players.map(function (_, i) { return (seat + i) % v.players.length; });
    order.forEach(function (i) {
      var p = v.players[i], b = el('button', 'chip' + (i === seat ? ' me' : ''));
      b.type = 'button'; b.appendChild(el('span', '', v.players.length > 3 && i === seat ? 'You' : names[i])); b.appendChild(el('b', '', p.points));
      var line = el('i');
      if (i !== seat && p.got.length) p.got.slice(0, 3).forEach(function (id) { line.appendChild(img(D.art(id))); });
      else line.textContent = i === seat ? v.me.deck + ' to draw' : v.round > 1 ? 'no card' : '';
      b.appendChild(line); b.setAttribute('aria-label', names[i] + ', ' + pointsWord(p.points));
      press(b, function () { openSheet({ player: i }); });
      box.appendChild(b);
    });
  }
  var lastJobs = 0;
  function trucks() {
    var box = $('trucks'), me = v.me; box.textContent = '';
    SIM.TRUCKS.forEach(function (name, i) {
      var job = me.jobs[i], blocked = i >= me.trucks, d = el('div', 'slot ' + (blocked ? 'blocked' : job ? 'busy' : 'free') + (job && i === me.jobs.length - 1 && me.jobs.length > lastJobs ? ' fresh' : ''));
      d.setAttribute('role', 'listitem');
      d.appendChild(img(D.truckArt(i), 'truck'));
      if (job) { d.appendChild(img(D.art(job.id), 'job')); d.setAttribute('aria-label', name + ' did ' + CARDS[job.id].name); }
      else if (blocked) { d.appendChild(img(D.art('elk'), 'job')); d.setAttribute('aria-label', name + ' is stuck behind elk'); }
      else { d.appendChild(el('p', '', name)); d.setAttribute('aria-label', name + ' is free'); }
      box.appendChild(d);
    });
    lastJobs = me.jobs.length;
  }
  function piles() { return ['creek', 'imogene', 'rubicon', 'bear'].concat(v.market, ['drum', 'tanker']); }
  function market() {
    var box = $('market'), had = document.activeElement && document.activeElement.parentNode === box ? document.activeElement.dataset.id : null; box.textContent = '';
    piles().forEach(function (id) {
      var c = CARDS[id], left = v.supply[id], on = v.open[id], b = el('button', 'tile ' + (!on ? 'gone' : v.can[id] ? 'can' : 'cant'));
      b.type = 'button'; b.dataset.id = id;
      b.appendChild(img(D.art(id))); b.appendChild(el('span', 'name', c.name)); b.appendChild(el('span', 'text', words(id)));
      b.appendChild(costOf(id, Math.max(0, c.cost - v.me.off))); b.appendChild(el('span', 'left', left));
      if (c.points) b.appendChild(el('span', 'pts', c.points + (c.points > 1 ? ' pts' : ' pt')));
      b.setAttribute('aria-label', c.name + ', ' + c.cost + ' fuel, ' + left + ' left. ' + words(id));
      press(b, function () { openSheet({ pile: id }); });
      box.appendChild(b); if (had === id) b.focus({ preventScroll: true });
    });
  }
  var dealt = 0;
  function hand() {
    var box = $('hand'), me = v.me, had = document.activeElement && document.activeElement.parentNode === box ? +document.activeElement.dataset.i : -1;
    var fresh = dealt !== v.round + ':' + seat; dealt = v.round + ':' + seat;
    box.textContent = '';
    // While a Tune-up is choosing, its own card is left out.
    me.hand.forEach(function (id, i) {
      if (picking && i === picking.i) return;
      var c = CARDS[id], at = picking ? (i > picking.i ? i - 1 : i) : i;
      var b = el('button', 'card ' + c.kind + (me.lit[i] ? ' lit' : '') + (picking && picking.out.indexOf(at) >= 0 ? ' pick' : '') + (fresh ? ' new' : ''));
      b.type = 'button'; b.dataset.i = i; if (fresh) b.style.animationDelay = i * 40 + 'ms';
      b.appendChild(img(D.art(id))); b.appendChild(el('span', 'name', c.name)); b.appendChild(el('span', 'text', words(id)));
      b.appendChild(el('span', 'gist', me.lit[i] ? 'bonus!' : gist(id)));
      b.setAttribute('aria-label', c.name + '. ' + words(id) + (me.lit[i] ? ' Its bonus would count now.' : ''));
      press(b, function () { if (picking) toss(at); else openSheet({ i: i }); });
      box.appendChild(b); if (had === i) b.focus({ preventScroll: true });
    });
    if (!me.hand.length && !me.done && state !== 'over') box.appendChild(el('p', 'none', 'No cards left in hand.'));
  }

  // Cards and buttons answer a click, so a finger can still scroll the rows. A mouse doesn't leave focus on them.
  function press(b, run) {
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', function () { SOUND.wake(); run(); });
  }

  // ---------- A card up close ----------

  function openSheet(o) {
    if (state !== 'playing' && !o.player && o.player !== 0) return;
    var body = $('sheet-body'), go = $('sheet-go'), me = v.me, fresh = !open || JSON.stringify(open) !== JSON.stringify(o);
    body.textContent = ''; go.hidden = true; go.onpick = null;
    function line(cls, words) { var p = el('p', cls, words); body.appendChild(p); return p; }
    function head(id, kind) {
      var c = CARDS[id]; body.appendChild(img(D.art(id), 'big'));
      var h = el('h2', '', c.name); h.id = 'sheet-name'; body.appendChild(h); line('kind', kind);
      line('rule', words(id));
    }
    function cost(id, price) { var c = CARDS[id]; return price + ' fuel' + (c.wood ? ', ' + c.wood + ' wood' : '') + (c.rock ? ', ' + c.rock + ' rock' : ''); }
    var KIND = { fuel: 'Fuel', job: 'Job for a truck', badge: 'Badge of honor', mud: 'Stuck in your deck' };
    if (o.player !== undefined) {
      var p = v.players[o.player], h = el('h2', '', names[o.player]); h.id = 'sheet-name'; body.appendChild(h);
      line('rule', pointsWord(p.points) + ', ' + p.cards + ' cards');
      var badges = Object.keys(p.badges).filter(function (id) { return p.badges[id]; });
      line('kind', badges.length ? badges.map(function (id) { return p.badges[id] + ' × ' + CARDS[id].name; }).join(', ') : 'No badges yet');
      [['Bought last round', p.got], ['Jobs last round', p.did]].forEach(function (pair) {
        if (o.player === seat || !pair[1].length) return;
        line('kind', pair[0] + ': ' + list(pair[1].map(function (id) { return CARDS[id].name; })));
        var row = el('div', 'row'); pair[1].forEach(function (id) { row.appendChild(img(D.art(id))); }); body.appendChild(row);
      });
    } else if (o.pile) {
      var id = o.pile, c = CARDS[id], price = Math.max(0, c.cost - me.off);
      head(id, KIND[c.kind] + ' · ' + cost(id, price) + ' · ' + v.supply[id] + ' left');
      if (c.more) line('more', c.more);
      go.hidden = false; go.textContent = 'Buy for ' + cost(id, price); go.disabled = !v.can[id];
      if (!v.can[id]) line('why', !v.open[id] ? 'None left' : me.done ? 'Your turn is over' : !me.buys ? 'You’ve bought all you can this turn' : me.fuel < price ? 'You have ' + me.fuel + ' fuel' : 'Not enough wood and rock in camp');
      go.onpick = function () { buy(id); };
    } else {
      var i = o.i, cid = me.hand[i]; if (cid === undefined) return closeSheet();
      var card = CARDS[cid];
      head(cid, KIND[card.kind]);
      if (card.more) line(me.lit[i] ? 'more lit' : 'more', card.more);
      if (card.kind === 'job') {
        var truck = SIM.TRUCKS[me.jobs.length];
        go.hidden = false; go.disabled = !!me.no[i];
        go.textContent = card.free ? 'Send the helper' : me.no[i] ? 'All trucks busy' : 'Send ' + truck;
        go.onpick = function () { if (card.trash) choose(i); else play(i); };
      } else if (card.kind === 'fuel') line('why', 'Fuel counts by itself. Just buy something.');
    }
    open = o; $('sheet').hidden = false;
    if (fresh) { SOUND.look(); (go.hidden || go.disabled ? $('sheet-close') : go).focus({ preventScroll: true }); }
  }
  function closeSheet() { open = null; $('sheet').hidden = true; }

  // ---------- What a player does ----------

  function can() { return state === 'playing' && v && !v.me.done && !g.over; }
  function order(o) { return can() && CREW.apply(g, seat, o); }
  function play(i, trash) {
    var id = v.me.hand[i], n = v.me.jobs.length;
    closeSheet();
    if (!order({ do: 'play', i: i, trash: trash })) return SOUND.no();
    SOUND.truck(CARDS[id].free ? 3 : n); render();
    var j = v.me.jobs[v.me.jobs.length - 1];
    if (CARDS[id].attack) tip('attack');
    if (j && (v.me.wood || v.me.rock)) tip('camp');
    if (v.me.jobs.length === 1) tip('second');
  }
  // A Tune-up asks what to throw away first.
  function choose(i) {
    closeSheet(); picking = { i: i, out: [] }; render(); say('Tap up to 2 cards to throw away for good, then Done.');
    $('end').textContent = 'Done'; $('end').disabled = false;
  }
  function toss(at) {
    var id = v.me.hand[at >= picking.i ? at + 1 : at];
    if (CARDS[id].kind === 'badge') return SOUND.no();
    var k = picking.out.indexOf(at); if (k >= 0) picking.out.splice(k, 1); else { picking.out.push(at); if (picking.out.length > 2) picking.out.shift(); }
    SOUND.look(); render(); $('end').textContent = 'Done';
  }
  function buy(id) {
    closeSheet();
    if (!order({ do: 'buy', id: id })) return SOUND.no();
    SOUND.buy(CARDS[id].kind === 'badge'); render();
    tip(CARDS[id].kind === 'badge' ? 'badge' : 'bought');
  }
  function endTurn() {
    if (picking) { var p = picking; picking = null; $('end').textContent = 'End turn'; hideTip(); return play(p.i, p.out); }
    // A second tap straight after a new hand is nearly always a mistake.
    if (!can() || performance.now() - roundAt < 600) return;
    closeSheet(); hideTip();
    order({ do: 'end' });
    var next = g.players.findIndex(function (q, i) { return seats[i] === null && !q.done; });
    if (next >= 0) { seat = next; return handOver(); }
    g.players.forEach(function (q, i) { if (seats[i] !== null && !g.over && !q.done) BOT.turn(g, i, seats[i]); });
    if (g.over) return finish();
    seat = seats.indexOf(null);
    if (humans() > 1) return handOver();
    render(); round();
  }

  // ---------- Tips and news ----------

  // One thing at a time, the first time it matters.
  var TIPS = {
    start: 'Fuel in your hand buys cards. Tap one in the market to look at it.',
    job: 'Tap a job in your hand, then send a truck to do it.',
    bought: 'New cards go to your throw-away pile. You’ll draw them soon.',
    badge: 'Badges win the game, but they take up room in your hand.',
    second: 'Some jobs do more after another truck. They light up.',
    camp: 'Wood and rock stay in camp. Some badges need them.',
    attack: 'Obstacles hit the others with their next hand.',
    end: 'Done? End your turn. You keep nothing but wood and rock.',
    guard: 'A flare or radio mast in hand keeps obstacles off.'
  };
  function tip(name) { if (told[name] || humans() > 1) return; told[name] = true; say(TIPS[name], false, true); }
  // News is shown at once, and a teaching tip waits its turn.
  function say(words, bad, wait) {
    if (wait && !$('tip').hidden) { if (tips.length < 2) tips.push(words); return; }
    $('tip').textContent = touch.matches ? words : words.replace(/Tap/g, 'Click').replace(/ tap/g, ' click');
    $('tip').classList.toggle('bad', !!bad); $('tip').hidden = false; tipLeft = 6;
  }
  function hideTip() { $('tip').hidden = true; tipLeft = 0; }
  function nextTip() { hideTip(); if (tips.length && state === 'playing') say(tips.shift()); }
  setInterval(function () { if (tipLeft > 0 && state === 'playing' && !document.hidden && !picking && (tipLeft -= 0.5) <= 0) nextTip(); }, 500);

  // What a new round brings: what hit you, what the others got, and then the first things to learn.
  function round() {
    if (shownRound === v.round) return;
    shownRound = v.round; roundAt = performance.now();
    var me = v.me, news = [], bad = false;
    var BLOW = { weeds: 'Tumbleweeds took a card', elk: 'Elk in the road: only two trucks', mud: 'You picked up mud' };
    if (me.hit.length) { bad = true; news.push(list(me.hit.map(function (k, n) { return n ? BLOW[k].charAt(0).toLowerCase() + BLOW[k].slice(1) : BLOW[k]; })) + '.'); SOUND.hit(); }
    else if (me.guard.length) { news.push('Your flare kept an obstacle off.'); SOUND.guard(); }
    else if (v.round > 1) SOUND.deal();
    v.players.forEach(function (p, i) {
      if (i === seat) return;
      var badges = p.got.filter(function (id) { return CARDS[id].kind === 'badge'; }), attacks = p.did.filter(function (id) { return CARDS[id].attack; });
      if (badges.length) news.push(names[i] + ' won ' + list(badges.map(function (id) { return CARDS[id].name; })) + '.');
      else if (attacks.length && me.hit.length) news.push(names[i] + ' sent ' + CARDS[attacks[0]].name + '.');
    });
    var soon = v.supply.rubicon <= 2 || v.supply.imogene <= 2;
    if (soon && v.round > 1) news.push('Last badges: ' + v.supply.rubicon + ' Rubicon, ' + v.supply.imogene + ' Imogene Pass. Then it’s over.');
    else if (v.round === v.limit) news.push('This is the last round.');
    if (news.length) say(news.join('\n'), bad);
    if (v.round === 1) tip('start');
    if (me.hand.some(function (id) { return CARDS[id].kind === 'job'; })) tip('job');
    if (v.round === 2) tip('end');
    if (me.hit.length) tip('guard');
  }

  // ---------- Input ----------

  function mute() { SOUND.wake(); SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  press($('mute'), mute); press($('pause'), pause); press($('end'), endTurn);
  press($('again'), function () {
    if (state === 'paused') return resume();
    if (state === 'pass') return takeSeat();
    if (state === 'over') { if (performance.now() - endedAt < 700) return; return begin(humans()); }
    begin(1);
  });
  press($('helper'), passMenu); press($('two'), function () { begin(2); }); press($('three'), function () { begin(3); }); press($('four'), function () { begin(4); });
  press($('restart'), function () { begin(humans()); });
  press($('leave'), function () { if (state === 'over' && performance.now() - endedAt < 700) return; menu(); });
  press($('sheet-close'), closeSheet);
  press($('sheet-go'), function () { var run = $('sheet-go').onpick; if (run) run(); });
  $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) closeSheet(); });
  $('tip').addEventListener('click', function () { if (!picking) nextTip(); });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (k === 'm') return mute();
    if (k === 'escape') { if (open) closeSheet(); else if (state === 'paused') resume(); else pause(); return; }
    if (k === 'p') { if (state === 'paused') resume(); else pause(); return; }
    if (state !== 'playing' || e.repeat) return;
    if (k === 'e') endTurn();
    else if (/^[1-9]$/.test(k) && !picking && v.me.hand[+k - 1] !== undefined) { SOUND.wake(); openSheet({ i: +k - 1 }); }
  });

  function background() {
    var c = $('view'), w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    D.camp(c, w, h, Math.min(2, window.devicePixelRatio || 1), state === 'menu' ? { trucks: true, base: h * 0.86, scale: 0.7 } : { base: h * 0.3, trees: false });
  }
  window.addEventListener('resize', function () { background(); if (v && state !== 'menu') render(); });
  if (document.fonts) document.fonts.ready.then(function () { if (v && state !== 'menu') render(); });

  menu();

  // For tests
  window.BADGES_GAME = {
    get state() { return state; }, get sim() { return g; }, get view() { return v; }, get seat() { return seat; }, names: function () { return names.slice(); },
    // Lets a computer play the turn of whoever is here, then ends it.
    auto: function (plan) {
      if (!can()) return false;
      for (var n = 0; n < 40; n++) { var step = BOT.next(g, seat, plan || 'ranger'); if (!step || step.do === 'end') break; if (!BOT.act(g, seat, step)) break; }
      render(); roundAt = -1e9; endTurn(); return true;
    },
    render: render, begin: begin
  };
})();
