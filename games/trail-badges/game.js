// Trail Badges: screens and input. The rules are in sim.js, the computer players in bot.js, what a player may see in crew.js
// and the pictures in draw.js. The table is drawn only from a view (crew.js), for a game on this device or one online.
(function () {
  'use strict';
  var SIM = window.BADGES_SIM, BOT = window.BADGES_BOT, CREW = window.BADGES_CREW, D = window.BADGES_DRAW, SOUND = window.BADGES_SOUND, CARDS = SIM.CARDS;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), touch = window.matchMedia('(hover: none) and (pointer: coarse)');
  // state: menu, playing, paused, pass (waiting for the next person to take the device) or over.
  // g is the game on this device. seats: who runs each place, null for a person here, or the computer's plan.
  var state = 'menu', g = null, seats = [], names = [], seat = 0, v = null, picking = null, open = null, told = {}, tips = [], tipLeft = 0, endedAt = 0;
  // turnAt: when your turn began. heard: the last thing at the table already shown. think: how long until a computer's next step.
  var shownTurn = '', turnAt = 0, heard = 0, think = 0, STEP = 0.8;
  var COMPUTERS = [['Dusty', 'ranger'], ['Juniper', 'builder'], ['Moss', 'rowdy']];
  // Online. Each device sees only its own view of the table. The host runs the game: guests send what they want to do, and
  // the host checks it against the rules. net: the host's or the guest's side of the line, null otherwise.
  var room = null, net = null, TURN = 60, AWAY = 20, COLORS = ['#A9672F', '#3C5361', '#E0A23A', '#22333F'];
  // Trail Crew opens the page with ?crew=1 to 3 for a campsite visit, where the crew collects every badge once, together.
  var visit = +(/[?&]crew=([123])(?!\d)/.exec(location.search) || [0, 0])[1], home = 0;
  var memory = {};
  function load(key) { try { var x = localStorage.getItem('trail-badges-' + key); if (x !== null) return x; } catch (e) {} return memory[key]; }
  function save(key, x) { memory[key] = x; try { localStorage.setItem('trail-badges-' + key, x); } catch (e) {} }

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }

  // ---------- The end of a game, sharing and the high score table ----------

  var BADGES = SIM.BADGES || ['creek', 'imogene', 'rubicon', 'bear'], MARK = { creek: ['💧', '#3C5361'], imogene: ['🗻', '#8FA3AB'], rubicon: ['🪨', '#A9672F'], bear: ['🐻', '#C98529'] };
  var END = window.CONVOY_END.create({
    name: 'Trail Badges', folder: 'trail-badges', icon: '🏅', box: $('share'),
    lines: function (run) {
      var got = BADGES.filter(function (id) { return run.badges[id]; }).map(function (id) { return MARK[id][0] + '×' + run.badges[id]; });
      return [(run.won ? 'Won' : 'Finished') + ' in ' + run.rounds + ' rounds with ' + pointsWord(run.points), got.join(' ') || 'No badges this time'];
    },
    marks: function (run) { var all = []; BADGES.forEach(function (id) { for (var i = 0; i < (run.badges[id] || 0); i++) all.push(MARK[id][1]); }); return all; },
    // Camp at the end of the day, with the badges that came home.
    scene: function (run) {
      var c = document.createElement('canvas'); D.camp(c, 1200, 490, 1, { base: 420, trucks: true, scale: 1.1 });
      var x = c.getContext('2d'), mine = []; x.setTransform(1, 0, 0, 1, 0, 0);
      BADGES.forEach(function (id) { if (run.badges[id]) mine.push(id); });
      mine.forEach(function (id, i) {
        var left = 600 - mine.length * 115 + i * 230 + 15;
        x.fillStyle = '#22333F'; x.fillRect(left - 6, 34, 212, 156); x.fillStyle = '#FBF6EA'; x.fillRect(left, 40, 200, 144); x.drawImage(D.picture(id), left, 40);
        x.fillStyle = '#22333F'; x.beginPath(); x.arc(left + 200, 184, 26, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#FBF6EA'; x.font = '800 34px Rokkitt, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(run.badges[id], left + 200, 186);
      });
      return c;
    }
  });
  // Badges are never lost, so this only rises. Winning adds to it, and more for winning sooner.
  function scoreOf(points, won, rounds) { return points * 100 + (won ? 500 + Math.max(0, SIM.RULES.rounds - rounds) * 50 : 0); }
  // The game being counted, or null.
  var running = null;
  function started(players, alone, id) {
    var counted = false;
    // A guest who reloads rejoins the same game, which isn't a new one.
    if (id) try { counted = sessionStorage.getItem('trail-badges-counted') === String(id); sessionStorage.setItem('trail-badges-counted', id); } catch (e) {}
    running = { level: 1 };
    END.start(alone ? { board: 'trail-badges', read: function () { return g ? scoreOf(g.points(0)) : 0; } } : {});
    if (!counted) { stats('start', { level: 1, players: players }); if (id) stats('event', 'played-online', { players: players }); }
  }
  function quit(how) { if (running) { stats('end', how); END.drop(); running = null; } }

  function el(tag, cls, words) { var e = document.createElement(tag); if (cls) e.className = cls; if (words !== undefined) e.textContent = words; return e; }
  function img(src, cls) { var i = el('img', cls); i.src = src; i.alt = ''; return i; }
  function text(id, words) { if ($(id).textContent !== String(words)) $(id).textContent = words; }
  function list(words) { return words.length < 3 ? words.join(' and ') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }

  var DROP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2Q20 12 19 16a7 7 0 0 1-14 0Q4 12 12 2Z"/></svg>';
  var WOOD = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#D9A86A"/><circle cx="12" cy="12" r="4" fill="#6E4524"/></svg>';
  var ROCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#C9CDD0" d="M1 21 5 8l9-5 9 11-2 7Z"/></svg>';
  function costOf(id, price) {
    var c = el('span', 'cost'); c.innerHTML = DROP; c.appendChild(document.createTextNode(price));
    // Wood and rock each get their own picture and number, so two and two never reads as twenty-two.
    if (CARDS[id].wood) {
      var w = el('span', 'more');
      [[WOOD, CARDS[id].wood], [ROCK, CARDS[id].rock]].forEach(function (r) { var one = el('span'); one.innerHTML = r[0]; one.appendChild(document.createTextNode(r[1])); w.appendChild(one); });
      c.appendChild(w);
    }
    return c;
  }
  function words(id) { var c = CARDS[id]; return c.text || (c.kind === 'fuel' ? '+' + c.fuel + ' fuel.' : c.kind === 'badge' ? c.points + (c.points > 1 ? ' points.' : ' point.') : ''); }
  // A small phone drops the last word of the longest names rather than cut them off.
  function tileName(id) {
    var name = CARDS[id].name, rest = { creek: ' Creek', bear: ' Pass', firewood: ' stack' }[id];
    var n = el('span', 'name', rest ? name.slice(0, -rest.length) : name);
    if (rest) n.appendChild(el('span', 'rest', rest));
    return n;
  }
  // A card's words, with what a truck in the right place adds.
  function rules(id) { var t = el('span', 'text', words(id)); if (CARDS[id].more) t.appendChild(el('em', '', CARDS[id].more)); return t; }
  // The frame a card wears: what sort of thing it is, at a glance.
  function frame(id) { var c = CARDS[id]; return 'k-' + (c.attack ? 'attack' : c.guard ? 'guard' : c.kind); }
  // A few words for the bottom of a card in a small hand.
  var GIST = { hatchet: 'wood, fuel', prybar: 'rock, fuel', spotter: '+2 cards', helper: 'no truck', firewood: '+2 wood', crusher: '+2 rock', kitchen: 'more cards', supply: 'trade', winch: '+fuel', towrope: 'again', lights: 'card, fuel', shortcut: 'cheaper', tuneup: 'thin out', skirun: '+3 fuel', flare: 'guard', radio: 'guard', weeds: 'obstacle', elk: 'obstacle', mudpit: 'obstacle', mud: 'useless' };
  function gist(id) { var c = CARDS[id]; return c.kind === 'fuel' ? '+' + c.fuel + ' fuel' : c.kind === 'badge' ? c.points + (c.points > 1 ? ' points' : ' point') : GIST[id]; }

  // ---------- Screens ----------

  var ROW = ['again', 'helper', 'two', 'three', 'four', 'together', 'volume', 'restart', 'leave', 'games'];
  function still() { if (net) net = null; if (room && room.online()) room.leave(); }
  function show(title, note, buttons, part) {
    text('title', title); text('note', note);
    ROW.forEach(function (id) { $(id).hidden = !buttons[id]; if (buttons[id] && id !== 'games') text(id, buttons[id]); });
    $('room').hidden = part !== 'choose' && part !== 'lobby'; $('share').hidden = part !== 'over'; $('keys').hidden = !!part;
    $('panel').hidden = false; $('panel').scrollTop = 0; closeSheet();
    var first = ROW.filter(function (id) { return !$(id).hidden; })[0]; if (first) $(first).focus({ preventScroll: true });
  }
  var GOAL = 'Work together. Buy each of the four badges once between you.';
  function menu() {
    quit('left'); END.drop(); still(); state = 'menu'; g = null; v = null; root.className = 'menu'; hideTip(); tips = []; lastJobs = 0; dealt = '';
    show('Trail Badges', visit ? GOAL + ' Alone, or with your crew.' : 'Start with a few jerry cans and a hatchet. Send three trucks to work, buy better cards, and carry home the most badges of honor.', { again: 'Play', helper: 'Pass and play', together: 'Play together', games: true });
    background();
  }
  function passMenu() { show('Pass and play', 'One device, passed around. How many people?', { two: '2 people', three: '3 people', four: '4 people', leave: 'Back' }); }

  // people: how many at this device. A table has at least three, filled with computer players.
  function begin(people) {
    quit('restarted'); net = null;
    var humans = []; for (var i = 0; i < people; i++) humans.push(true);
    deal(humans, visit ? people : Math.max(3, people), function (i) { return people === 1 ? 'You' : 'Player ' + (i + 1); });
    started(people, people === 1 && !visit);
    if (people > 1) handOver(); else { render(); news(); }
  }
  // A new game. Places that aren't a person's get a computer player.
  function deal(people, table, name) {
    var seed = Math.floor(Math.random() * 4294967296) || 1;
    g = new SIM.Game(visit ? { seed: seed, players: table, market: SIM.CREWS.market, goal: true, drums: SIM.CREWS.drums[visit - 1] } : { seed: seed, players: table, market: load('played') ? undefined : SIM.FIRST });
    seats = []; names = [];
    var attacks = g.market.some(function (id) { return CARDS[id].attack; });
    for (var i = 0, c = 0; i < table; i++) {
      if (people[i]) { seats.push(null); names.push(name(i)); continue; }
      // The second computer player likes obstacles, so it only does where there are some.
      // Helping a crew, a computer player goes after wood and rock.
      seats.push(visit ? 'hauler' : c === 1 && attacks ? 'rowdy' : COMPUTERS[c][1]); names.push(COMPUTERS[c % 3][0]); c++;
    }
    fresh(); seat = 0; save('played', '1');
  }
  var sideways = window.matchMedia('(max-height: 520px) and (orientation: landscape)');
  function fresh() { home = 0; told = {}; tips = []; picking = null; shownTurn = ''; heard = 0; think = STEP; lastJobs = 0; dealt = ''; hideTip(); caption(''); root.className = ''; state = 'playing'; $('panel').hidden = true; background(); }
  function humans() { return seats.filter(function (s) { return s === null; }).length; }
  // Only one device being passed around hides hands between turns.
  function passing() { return !net && humans() > 1; }
  // Pass and play: nobody's cards show until they say it's them.
  function handOver() {
    state = 'pass'; render(); root.classList.add('hidden-hand'); hideTip();
    show('Pass to ' + names[seat], 'Round ' + g.round + '. No peeking at each other’s cards.', { again: 'I’m ' + names[seat], leave: 'Menu' });
  }
  // Sitting down, only what's happened since this player's last turn is news.
  function takeSeat() {
    state = 'playing'; root.classList.remove('hidden-hand'); $('panel').hidden = true; picking = null; tips = []; hideTip(); shownTurn = ''; lastJobs = 0; dealt = '';
    render(); heard = v.feed.length ? v.feed[v.feed.length - 1].n : 0; news();
  }
  function pause() {
    if (state !== 'playing') return;
    var where = 'Round ' + v.round + '. You have ' + pointsWord(v.players[seat].points) + '.';
    state = 'paused'; show('Paused', net ? where + ' The game goes on without you.' : where, net ? { again: 'Keep playing', volume: 'Volume', leave: 'Leave game' } : { again: 'Keep playing', volume: 'Volume', restart: 'Start over', leave: 'Menu' });
  }
  function resume() { state = 'playing'; $('panel').hidden = true; render(); news(); }
  function pointsWord(n) { return n + (n === 1 ? ' point' : ' points'); }

  function finish() {
    state = 'over'; endedAt = performance.now(); if (g) v = CREW.view(g, seat, names);
    var order = v.players.map(function (p, i) { return i; }).sort(function (a, b) { return v.players[b].points - v.players[a].points || v.players[a].cards - v.players[b].cards; });
    var me = passing() ? -1 : seat, won = v.winners.indexOf(me) >= 0 || (visit > 0 && v.winners.length > 0);
    var title = visit ? (won ? 'Every badge is home' : 'Out of daylight') : v.winners.length > 1 ? 'A shared trail' : won ? 'You win!' : names[v.winners[0]] + (me >= 0 ? ' wins on points' : ' wins!');
    var note = visit ? v.collected.length + ' of 4 badges in ' + v.round + (v.round > 1 ? ' rounds' : ' round') : order.map(function (i) { return names[i] + ': ' + pointsWord(v.players[i].points) + ', ' + v.players[i].cards + ' cards'; }).join('\n');
    if (net) room.over();
    // With one device passed around, what's shared is the winner's game.
    var who = me >= 0 ? me : v.winners[0] || 0, p = v.players[who], mine = v.winners.indexOf(who) >= 0, alone = !net && humans() === 1;
    var run = { score: scoreOf(p.points, mine, v.round), points: p.points, rounds: v.round, won: mine, badges: p.badges, record: false };
    if (alone && !visit && run.score > END.best('best')) { run.record = true; END.keep('best', run.score); }
    if (!visit) note += '\nScore: ' + run.score.toLocaleString() + (run.record ? ', a new best!' : '');
    if (visit && won) celebrate();
    hideTip(); caption(''); render(); show(title, note, net ? { again: 'Back to the crew', leave: 'Leave game' } : { again: 'Play again', leave: 'Menu' }, 'over');
    END.show(run);
    if (running) { stats('end', me < 0 || won ? 'won' : 'lost'); running = null; }
    if (me >= 0) (won ? SOUND.won : SOUND.lost)(); else SOUND.won();
  }

  // Trail Crew photographs the canvas behind the game, so the badges that came home are drawn there.
  function celebrate() {
    var c = $('view'), w = root.clientWidth, h = root.clientHeight, k = Math.min(2, window.devicePixelRatio || 1);
    D.camp(c, w, h, k, { trucks: true, base: h * 0.86, scale: 0.7 });
    var x = c.getContext('2d'), size = Math.min(w / 4.4, h / 4, 200); x.setTransform(k, 0, 0, k, 0, 0);
    SIM.BADGES.forEach(function (id, i) {
      var left = w / 2 + (i - 2) * size * 1.05 + 1, top = h * 0.42, wide = size - 2, tall = size * 0.72;
      x.save(); x.beginPath(); x.roundRect(left, top, wide, tall, size * 0.1); x.clip(); x.drawImage(D.picture(id), left, top, wide, tall); x.restore();
      x.beginPath(); x.roundRect(left, top, wide, tall, size * 0.1); x.lineWidth = 3; x.strokeStyle = '#22333F'; x.stroke();
    });
  }

  // ---------- The table ----------

  function render() {
    if (g) v = CREW.view(g, seat, names);
    var me = v.me;
    text('round-n', v.round); text('fuel', me.fuel); text('wood', me.wood); text('rock', me.rock); text('buys', me.buys);
    players(); trucks(); market(); hand();
    var more = me.no.some(function (n) { return !n; });
    $('end').classList.toggle('ready', mine() && !more && !Object.keys(v.can).some(function (id) { return v.can[id] && CARDS[id].cost > 0; }));
    text('end', picking ? 'Done' : mine() || v.over ? 'End turn' : names[v.turn] + '’s turn');
    $('end').disabled = state === 'over' || !mine() || !!(net && net.open && net.open.length);
    timer();
    place();
    if (open) openSheet(open);
  }
  function mine() { return !!v && !v.over && v.turn === seat; }
  function players() {
    var box = $('players'); box.textContent = '';
    var order = v.players.map(function (_, i) { return (seat + i) % v.players.length; });
    order.forEach(function (i) {
      var p = v.players[i], b = el('button', 'chip' + (i === seat ? ' me' : '') + (i === v.turn && !v.over ? ' turn' : ''));
      b.type = 'button'; // Four names don't fit across a phone, so they're cut to a letter and a number.
      var short = v.players.length > 3 && innerWidth <= 700;
      b.appendChild(el('span', '', short ? names[i].replace(/^(P|F)\w+ (\d)$/, '$1$2') : names[i])); b.appendChild(el('b', '', p.points));
      var line = el('i');
      if (i !== seat && p.got.length) p.got.slice(0, 3).forEach(function (id) { line.appendChild(img(D.art(id))); });
      else line.textContent = i === seat ? v.me.deck + ' to draw' : i === v.turn && !v.over ? 'playing' : '';
      b.appendChild(line); b.setAttribute('aria-label', names[i] + ', ' + pointsWord(p.points));
      press(b, function () { openSheet({ player: i }); });
      box.appendChild(b);
    });
  }
  // Your trucks on your turn, and whoever's playing theirs when it isn't.
  var lastJobs = 0;
  function trucks() {
    var box = $('trucks'), me = v.me, own = mine() || v.over, who = own ? '' : names[v.turn] + '’s ';
    var jobs = own ? me.jobs.map(function (j) { return j.id; }) : v.theirs.jobs, has = own ? me.trucks : v.theirs.trucks;
    box.textContent = ''; box.classList.toggle('theirs', !own);
    SIM.TRUCKS.forEach(function (name, i) {
      var job = jobs[i], blocked = i >= has, d = el('div', 'slot ' + (blocked ? 'blocked' : job ? 'busy' : 'free') + (job && i === jobs.length - 1 && jobs.length > lastJobs ? ' fresh' : ''));
      d.setAttribute('role', 'listitem');
      d.appendChild(img(D.truckArt(i), 'truck'));
      if (job) { d.appendChild(img(D.art(job), 'job')); d.setAttribute('aria-label', who + name + ' did ' + CARDS[job].name); }
      else if (blocked) { d.appendChild(img(D.art('elk'), 'job')); d.setAttribute('aria-label', who + name + ' is stuck behind elk'); }
      else { d.appendChild(el('p', '', name)); d.setAttribute('aria-label', who + name + ' is free'); }
      box.appendChild(d);
    });
    lastJobs = jobs.length;
  }
  // What someone else just did, along the bottom of the trucks.
  var captionLeft = 0;
  function caption(words) { $('caption').textContent = words; $('caption').hidden = !words; captionLeft = words ? 4 : 0; }
  function piles() { return ['creek', 'imogene', 'rubicon', 'bear'].concat(v.market, ['drum', 'tanker']); }
  function market() {
    var box = $('market'), had = document.activeElement && document.activeElement.parentNode === box ? document.activeElement.dataset.id : null; box.textContent = '';
    piles().forEach(function (id) {
      var c = CARDS[id], left = v.supply[id], on = left > 0, b = el('button', 'tile ' + frame(id) + ' ' + (!on ? 'gone' : v.can[id] ? 'can' : 'cant'));
      b.type = 'button'; b.dataset.id = id;
      b.appendChild(img(D.art(id))); b.appendChild(tileName(id)); b.appendChild(rules(id));
      // Too small for the words: a mark says which truck it likes.
      if (c.bonus) b.appendChild(el('span', 'mark', c.bonus));
      b.appendChild(costOf(id, Math.max(0, c.cost - v.me.off))); b.appendChild(el('span', 'left', left));
      // Working together, a badge someone has bought says so instead of its points.
      var got = !!v.collected && v.collected.indexOf(id) >= 0;
      if (c.points) b.appendChild(el('span', 'pts' + (got ? ' got' : ''), got ? 'Got' : c.points + (c.points > 1 ? ' pts' : ' pt')));
      b.setAttribute('aria-label', c.name + ', ' + c.cost + ' fuel, ' + (c.wood ? c.wood + ' wood, ' + c.rock + ' rock, ' : '') + left + ' left. ' + (got ? 'The crew has it. ' : '') + words(id) + (c.more ? ' ' + c.more : ''));
      press(b, function () { openSheet({ pile: id }); });
      box.appendChild(b); if (had === id) b.focus({ preventScroll: true });
    });
  }
  var dealt = '';
  function hand() {
    var box = $('hand'), me = v.me, had = document.activeElement && document.activeElement.parentNode === box ? +document.activeElement.dataset.i : -1;
    // A new hand is dealt out, once, however many times the table's drawn.
    var key = seat + ':' + (mine() ? v.round : v.turn < seat ? v.round : v.round + 1), fresh = dealt !== key; dealt = key;
    box.textContent = '';
    // While a Tune-up is choosing, its own card is left out.
    me.hand.forEach(function (id, i) {
      if (picking && i === picking.i) return;
      var c = CARDS[id], at = picking ? (i > picking.i ? i - 1 : i) : i;
      var b = el('button', 'card ' + frame(id) + ' ' + c.kind + (me.lit[i] ? ' lit' : '') + (picking && picking.out.indexOf(at) >= 0 ? ' pick' : '') + (fresh ? ' new' : ''));
      b.type = 'button'; b.dataset.i = i; if (fresh) b.style.animationDelay = i * 40 + 'ms';
      b.appendChild(img(D.art(id))); b.appendChild(el('span', 'name', c.name)); b.appendChild(rules(id));
      b.appendChild(el('span', 'gist', me.lit[i] ? 'bonus!' : gist(id)));
      b.setAttribute('aria-label', c.name + '. ' + words(id) + (me.lit[i] ? ' Its bonus would count now.' : ''));
      press(b, function () { if (picking) toss(at); else openSheet({ i: i }); });
      box.appendChild(b); if (had === i) b.focus({ preventScroll: true });
    });
    if (!me.hand.length && state !== 'over') box.appendChild(el('p', 'none', 'No cards left in hand.'));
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
    var waitFor = !mine() && !v.over ? 'It’s ' + names[v.turn] + '’s turn' : '';
    function line(cls, words) { var p = el('p', cls, words); body.appendChild(p); return p; }
    // The card at full size. Its bonus, if it has one, goes in the same box as its rule.
    var panel = null;
    function head(id, kind, price) {
      var c = CARDS[id], face = el('div', 'face ' + frame(id)), title = el('div', 'title');
      var h = el('h2', '', c.name); h.id = 'sheet-name'; title.appendChild(h);
      if (c.cost) title.appendChild(costOf(id, price));
      face.appendChild(title); face.appendChild(img(D.art(id), 'big'));
      if (c.points) face.appendChild(el('span', 'pts', c.points + (c.points > 1 ? ' pts' : ' pt')));
      face.appendChild(el('p', 'kind', (c.attack ? 'Obstacle · ' : c.guard ? 'Guard · ' : '') + kind));
      panel = el('div', 'words'); panel.appendChild(el('p', 'rule', words(id))); face.appendChild(panel);
      body.appendChild(face);
    }
    function note(cls, words) { panel.appendChild(el('p', cls, words)); }
    function cost(id, price) { var c = CARDS[id]; return price + ' fuel' + (c.wood ? ', ' + c.wood + ' wood' : '') + (c.rock ? ', ' + c.rock + ' rock' : ''); }
    var KIND = { fuel: 'Fuel', job: 'Job for a truck', badge: 'Badge of honor', mud: 'Stuck in your deck' };
    if (o.player !== undefined) {
      var p = v.players[o.player], h = el('h2', '', names[o.player]); h.id = 'sheet-name'; body.appendChild(h);
      line('rule', pointsWord(p.points) + ', ' + p.cards + ' cards');
      var badges = Object.keys(p.badges).filter(function (id) { return p.badges[id]; });
      line('kind', badges.length ? badges.map(function (id) { return p.badges[id] + ' × ' + CARDS[id].name; }).join(', ') : 'No badges yet');
      [[o.player === v.turn ? 'Bought this turn' : 'Bought last turn', p.got], [o.player === v.turn ? 'Jobs this turn' : 'Jobs last turn', p.did]].forEach(function (pair) {
        if (o.player === seat || !pair[1].length) return;
        line('kind', pair[0] + ': ' + list(pair[1].map(function (id) { return CARDS[id].name; })));
        var row = el('div', 'row'); pair[1].forEach(function (id) { row.appendChild(img(D.art(id))); }); body.appendChild(row);
      });
    } else if (o.pile) {
      var id = o.pile, c = CARDS[id], price = Math.max(0, c.cost - me.off);
      head(id, KIND[c.kind] + ' · ' + v.supply[id] + ' left', price);
      if (c.more) note('bonus', c.more);
      go.hidden = false; go.textContent = 'Buy for ' + cost(id, price); go.disabled = !v.can[id];
      if (!v.can[id]) line('why', !v.supply[id] ? 'None left' : waitFor ? waitFor : !me.buys ? 'You’ve bought all you can this turn' : me.fuel < price ? 'You have ' + me.fuel + ' fuel' : 'Not enough wood and rock in camp');
      go.onpick = function () { buy(id); };
    } else {
      var i = o.i, cid = me.hand[i]; if (cid === undefined || (o.id && o.id !== cid)) return closeSheet();
      o.id = cid;
      var card = CARDS[cid];
      head(cid, KIND[card.kind], card.cost);
      if (card.more) note(me.lit[i] ? 'bonus lit' : 'bonus', card.more);
      if (card.kind === 'job') {
        var truck = SIM.TRUCKS[me.jobs.length];
        go.hidden = !!waitFor; go.disabled = !!me.no[i];
        go.textContent = card.free ? 'Send the helper' : me.no[i] ? 'All trucks busy' : 'Send ' + truck;
        if (waitFor) line('why', waitFor);
        go.onpick = function () { if (card.trash) choose(i); else play(i); };
      } else if (card.kind === 'fuel') line('why', 'Fuel counts by itself. Just buy something.');
    }
    open = o; $('sheet').hidden = false;
    if (fresh) { SOUND.look(); (go.hidden || go.disabled ? $('sheet-close') : go).focus({ preventScroll: true }); }
  }
  function closeSheet() { open = null; $('sheet').hidden = true; }

  // ---------- What a player does ----------

  function guest() { return net && !room.hosting; }
  function can() { return state === 'playing' && mine() && !(guest() && net.open.length); }
  // A guest asks the host, and hears back what happened.
  function order(o) {
    if (!can()) return false;
    if (!guest()) { var ok = CREW.apply(g, seat, o); if (ok && net) net.send = 0; return ok; }
    net.open.push({ n: ++net.n, r: v.round, o: o }); net.resend = 0; wire(0); return true;
  }
  function play(i, trash) {
    var id = v.me.hand[i], n = v.me.jobs.length;
    closeSheet();
    if (!order({ do: 'play', i: i, trash: trash })) return SOUND.no();
    SOUND.truck(CARDS[id].free ? 3 : n); render();
    if (guest()) return;
    var j = v.me.jobs[v.me.jobs.length - 1];
    if (CARDS[id].attack) tip('attack');
    if (j && (v.me.wood || v.me.rock)) tip('camp');
    if (v.me.jobs.length === 1) tip('second');
  }
  // A Tune-up asks what to throw away first.
  function choose(i) {
    closeSheet(); picking = { i: i, out: [] }; render(); say('Tap up to 2 cards to throw away for good, then Done.');
  }
  function toss(at) {
    var id = v.me.hand[at >= picking.i ? at + 1 : at];
    if (CARDS[id].kind === 'badge') return SOUND.no();
    var k = picking.out.indexOf(at); if (k >= 0) picking.out.splice(k, 1); else { picking.out.push(at); if (picking.out.length > 2) picking.out.shift(); }
    SOUND.look(); render();
  }
  function buy(id) {
    closeSheet();
    if (!order({ do: 'buy', id: id })) return SOUND.no();
    SOUND.buy(CARDS[id].kind === 'badge');
    // Working together, the last badge ends it there and then.
    if (!guest() && g.over) return finish();
    render(); if (visit) news();
    tip(CARDS[id].kind === 'badge' ? 'badge' : 'bought');
  }
  function endTurn() {
    if (picking) { var p = picking; picking = null; hideTip(); return play(p.i, p.out); }
    // A second tap straight after your turn begins is nearly always a mistake.
    if (!can() || performance.now() - turnAt < 600) return;
    closeSheet(); hideTip();
    order({ do: 'end' });
    if (net) { render(); return; }
    think = STEP;
    if (g.over) return finish();
    // With one device passed around, the hand is put away until the next person says it's them.
    if (passing()) { if (seats[g.turn] === null) { seat = g.turn; return handOver(); } root.classList.add('hidden-hand'); }
    render(); news();
  }
  // One step of a computer's turn, so it can be watched.
  function computer(who) {
    var p = g.players[who], step = p.did.length + p.got.length < 20 && BOT.next(g, who, seats[who] || 'ranger');
    if (!step || !BOT.act(g, who, step)) g.end(who);
  }
  function computerStep() {
    computer(g.turn); think = STEP;
    if (g.over) return finish();
    if (passing() && seats[g.turn] === null) { seat = g.turn; return handOver(); }
    render(); news();
  }

  // ---------- Tips and news ----------

  // One thing at a time, the first time it matters.
  var TIPS = {
    goal: 'Work together. Buy each of the four badges once between you.',
    start: 'Fuel in your hand buys cards. Tap one in the market to look at it.',
    job: 'Tap a job in your hand, then send a truck to do it.',
    bought: 'New cards go to your throw-away pile. You’ll draw them soon.',
    badge: 'Badges win the game, but they take up room in your hand.',
    second: 'Some jobs do more after another truck. They light up.',
    camp: 'Wood and rock stay in camp. Some badges need them.',
    attack: 'Obstacles hit the others right away.',
    end: 'Done? End your turn. You draw your next hand straight away.',
    wait: 'While others play, look over your next hand and the market.',
    guard: 'A flare or radio mast in hand keeps obstacles off.'
  };
  function tip(name) { if (told[name] || passing()) return; told[name] = true; say(TIPS[name], false, true); }
  // Tips sit where nothing's needed just then: over the trucks, or on a sideways phone over the names, clear of the buttons.
  // One that says to send a truck can't hide them, so it goes along the bottom of the market.
  function place() {
    var box = $('tip'), low = /send a truck|your trucks/i.test(box.textContent);
    var spot = $(low ? 'market' : sideways.matches ? 'players' : 'truck-row').getBoundingClientRect();
    root.style.setProperty('--tip', Math.round(low ? spot.bottom - box.offsetHeight : spot.top) + 'px'); root.style.setProperty('--tip-x', Math.round(spot.left + spot.width / 2) + 'px'); root.style.setProperty('--tip-w', Math.round(spot.width) + 'px');
  }
  // News is shown at once, and a teaching tip waits its turn.
  function say(words, bad, wait) {
    if (wait && !$('tip').hidden) { if (tips.length < 2) tips.push(words); return; }
    $('tip').textContent = touch.matches ? words : words.replace(/Tap/g, 'Click').replace(/ tap/g, ' click');
    $('tip').classList.toggle('bad', !!bad); $('tip').hidden = false; tipLeft = 6; if (v) { place(); place(); }
  }
  function hideTip() { $('tip').hidden = true; tipLeft = 0; }
  function nextTip() { hideTip(); if (tips.length && state === 'playing') say(tips.shift()); }
  // ---------- Playing together ----------

  function timer() {
    var left = net && mine() ? net.left : 99, soon = left <= 20;
    $('round').classList.toggle('soon', soon); text('round-label', soon ? 'Time' : 'Round'); text('round-n', soon ? Math.max(0, left) : v.round);
  }
  function online() {
    var players = room.start(), table = visit ? players.length : players.length < 2 ? 3 : players.length, friends = 0;
    net = { heard: [], away: [], auto: [], clock: 0, left: TURN, send: 0, turn: '1:0', mark: '' };
    var people = []; for (var i = 0; i < table; i++) { people.push(!i || !!players[i]); net.heard.push(0); net.away.push(0); net.auto.push(false); }
    deal(people, table, function (i) { if (!i) return 'You'; ++friends; return room.initials(i) || 'Friend ' + friends; });
    started(friends + 1, false, room.run);
    render(); news(); hostStep(0);
  }
  function hostStep(dt) {
    if (!net || !g) return;
    if (!g.over) {
      // Someone who's only switched apps gets a moment before the computer plays for them.
      net.away.forEach(function (t, i) { if (t > 0 && (net.away[i] += dt) > AWAY) net.auto[i] = true; });
      var who = g.turn;
      net.clock += dt;
      if (seats[who] !== null || net.auto[who]) { if ((think -= dt) <= 0) { computer(who); think = STEP; } }
      else if (net.clock >= TURN) g.end(who);
      // A new turn starts the clock again, before anyone is told about it.
      if (net.turn !== g.round + ':' + g.turn) { net.turn = g.round + ':' + g.turn; net.clock = 0; think = STEP; }
      net.left = Math.ceil(TURN - net.clock);
    }
    var mark = g.seq + ' ' + g.round + ' ' + g.turn + ' ' + g.over;
    var moved = mark !== net.mark; net.mark = mark;
    if (moved && state !== 'over') changed(); else if (state === 'playing') timer();
    if (moved) net.send = 0;
    wire(dt);
  }
  // Something changed at the table: draw it, and tell the new round or the end.
  function changed() {
    if (g) v = CREW.view(g, seat, names);
    if (picking && !mine()) picking = null;
    if (v.over) return finish();
    render(); if (state === 'playing') news();
  }
  function wire(dt) {
    if (!net) return;
    if (guest()) {
      if ((net.resend -= dt) <= 0) { net.resend = 0.8; if (net.open.length) room.send({ t: 'do', run: room.run, orders: net.open.slice(0, 8) }); }
      return;
    }
    if ((net.send -= dt) > 0) return;
    net.send = 1;
    var kinds = seats.map(function (s, i) { return !i ? 0 : s === null ? 1 : 2; });
    seats.forEach(function (s, i) { if (i && s === null) room.tell(i, { t: 's', run: room.run, you: i, v: CREW.view(g, i, []), k: kinds, heard: net.heard[i], left: net.left }); });
  }
  function fromGuest(n, m) {
    if (!net || !g || m.t !== 'do' || m.run !== room.run || !Array.isArray(m.orders)) return;
    m.orders.slice(0, 8).forEach(function (x) {
      if (!x || !(x.n > net.heard[n]) || x.n > net.heard[n] + 1000) return;
      net.heard[n] = Math.floor(x.n);
      // An order for a turn that's over mustn't be done in the next one. Out of turn, apply() says no.
      if (x.r === g.round) CREW.apply(g, n, x.o);
    });
    net.auto[n] = false; net.send = 0; hostStep(0);
  }
  function fromHost(m) {
    var view = CREW.clean(m.v), you = CREW.int(m.you, 0, 3);
    if (!view || view.seat !== you || !you || you >= view.players.length || !Array.isArray(m.k)) return;
    var friends = 0, computers = 0;
    var called = view.players.map(function (_, i) { var k = m.k[i]; if (k === 2) return COMPUTERS[computers++ % 3][0]; if (i !== you && room.initials(i)) { if (i) friends++; return room.initials(i); } if (!i) return 'Host'; friends++; return i === you ? 'You' : 'Friend ' + friends; });
    if (m.run !== room.run) { // The first news of a game starts it, so there's no one message to miss.
      if (view.over) return;
      room.run = m.run; room.playing(you); net = { open: [], n: CREW.int(m.heard, 0, 1e9), resend: 0, left: TURN };
      v = null;
      g = null; seats = []; seat = you; fresh(); save('played', '1');
      started(m.k.filter(function (k) { return k !== 2; }).length, false, m.run);
    }
    if (!net || !guest()) return;
    names = called; net.left = CREW.int(m.left, 0, TURN);
    var heard = CREW.int(m.heard, 0, 1e9), had = net.open.length; net.n = Math.max(net.n, heard); net.open = net.open.filter(function (x) { return x.n > heard; });
    var same = v && had === net.open.length && JSON.stringify(view) === JSON.stringify(v);
    v = view;
    if (same) { if (state === 'playing') timer(); return; }
    if (state !== 'over') changed();
  }
  var was = performance.now();
  setInterval(function () {
    var now = performance.now(), dt = Math.min(1, (now - was) / 1000); was = now;
    // A hidden host is kept going by room.background instead.
    if (document.hidden || !room) return;
    room.beat(dt);
    if (net) { if (guest()) wire(dt); else hostStep(dt); }
    else if (g && state === 'playing' && !g.over && seats[g.turn] !== null && (think -= dt) <= 0) computerStep();
  }, 100);

  setInterval(function () {
    if (state !== 'playing' || document.hidden) return;
    if (tipLeft > 0 && !picking && (tipLeft -= 0.5) <= 0) nextTip();
    if (captionLeft > 0 && (captionLeft -= 0.5) <= 0) caption('');
  }, 500);

  var BLOW = { weeds: 'Tumbleweeds took a card from your hand', elk: 'Elk in the road: only two trucks next turn', mud: 'You picked up mud' };
  // What's new at the table: what others are doing, what's hit you, and then what your own turn brings.
  function news() {
    if (!v || v.over) return;
    var bad = [], said = '';
    v.feed.forEach(function (e) {
      if (e.n <= heard) return;
      heard = e.n;
      if (e.type === 'hit' && e.seat === seat && !passing()) { bad.push(BLOW[e.kind] + '.'); SOUND.hit(); }
      else if (e.type === 'guard' && e.seat === seat && !passing()) { bad.push('A card in your hand kept an obstacle off.'); SOUND.guard(); }
      if (e.seat === seat && !passing()) return;
      var who = names[e.seat];
      if (e.type === 'job') { said = who + ': ' + CARDS[e.id].name; SOUND.truck(e.truck < 0 ? 3 : e.truck); }
      else if (e.type === 'buy') { said = who + ' bought ' + CARDS[e.id].name; SOUND.buy(CARDS[e.id].kind === 'badge'); if (CARDS[e.id].kind === 'badge') said = who + ' won ' + CARDS[e.id].name + '!'; }
      else if (e.type === 'trash') said = who + ' threw away ' + e.count + (e.count > 1 ? ' cards' : ' card');
    });
    if (visit) {
      if (v.collected.length > home && v.collected.length < 4) say(v.collected.length + ' of 4 badges home. Still to go: ' + list(SIM.BADGES.filter(function (id) { return v.collected.indexOf(id) < 0; }).map(function (id) { return CARDS[id].name; })) + '.');
      home = v.collected.length;
    }
    if (said) caption(said);
    if (bad.length) { say(bad.join('\n'), true); tip('guard'); }
    if (running && v.round > running.level) { running.level = v.round; stats('reach', { level: v.round }); }
    var key = seat + ':' + v.round;
    if (!mine() || shownTurn === key) { if (!mine() && v.round === 1 && !bad.length) tip('wait'); return; }
    shownTurn = key; turnAt = performance.now();
    if (net || humans() === 1) { if (v.round > 1 || v.turn) SOUND.deal(); }
    var me = v.me, words = [];
    // Passed around, what hit this player waits until they're the one holding the device.
    if (passing()) { if (me.hit.length) { words = me.hit.map(function (k) { return BLOW[k] + '.'; }); SOUND.hit(); } else if (me.guard.length) { words = ['A card in your hand kept an obstacle off.']; SOUND.guard(); } }
    var soon = v.supply.rubicon <= 2 || v.supply.imogene <= 2;
    if (soon && v.round > 1) words.push('Last badges: ' + v.supply.rubicon + ' Rubicon, ' + v.supply.imogene + ' Imogene Pass. Then it’s over.');
    else if (v.round === v.limit) words.push('This is the last round.');
    if (words.length && !bad.length) say(words.join('\n'), me.hit.length > 0);
    if (visit && v.round === 1) tip('goal');
    if (v.round === 1) tip('start');
    if (me.hand.some(function (id) { return CARDS[id].kind === 'job'; })) tip('job');
    if (v.round === 2) tip('end');
  }

  // ---------- Input ----------

  function mute() { SOUND.wake(); SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  press($('mute'), mute); press($('pause'), pause); press($('end'), endTurn);
  press($('again'), function () {
    if (state === 'lobby') { if (room.on === 'lobby' && room.hosting && room.ready()) room.count(online); return; }
    if (state === 'paused') return resume();
    if (state === 'pass') return takeSeat();
    if (state === 'over') { if (performance.now() - endedAt < 700) return; if (net) { net = null; return room.hosting ? room.lobby() : room.again(); } return begin(humans()); }
    begin(1);
  });
  press($('helper'), passMenu); press($('two'), function () { begin(2); }); press($('three'), function () { begin(3); }); press($('four'), function () { begin(4); });
  press($('restart'), function () { begin(humans()); });
  press($('leave'), function () {
    if (state === 'over' && performance.now() - endedAt < 700) return;
    // From the lobby's steps, back goes to the choices first.
    if (state === 'lobby' && room.on !== 'choose' && room.on !== 'off') return room.choose();
    menu();
  });
  press($('together'), function () { room.choose(); });
  press($('sheet-close'), closeSheet);
  press($('sheet-go'), function () { var run = $('sheet-go').onpick; if (run) run(); });
  $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) closeSheet(); });
  $('tip').addEventListener('click', function () { if (!picking) nextTip(); });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    // A join code has Ms and Ps in it.
    if (e.target && e.target.tagName === 'INPUT') return;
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

  room = window.CONVOY_ROOM({
    game: 'trail-badges', name: 'Trail Badges', version: 3, most: 4, box: $('room'), go: $('again'), colors: COLORS, computers: 'computer player', place: 'seat',
    here: function () { SOUND.wake(); room.leave(); passMenu(); },
    show: function (view) {
      SOUND.wake(); quit('left'); net = null; g = null; v = null; seats = []; hideTip(); root.className = 'menu'; state = 'lobby';
      show(view.title, view.note, { again: view.start && 'Start', leave: view.back }, view.part || 'room'); background();
    },
    joined: function () { SOUND.turn(); },
    took: function (n) { if (!net || !g) return; if (seats[n] !== null) { seats[n] = null; names[n] = room.initials(n) || 'Friend ' + n; } net.auto[n] = false; net.away[n] = 0; net.heard[n] = 0; net.send = 0; say(names[n] + ' is here'); render(); },
    left: function (n) { if (!net) return; net.auto[n] = true; say(names[n] + ' left. A computer takes over'); },
    away: function (n, is) { if (!net) return; net.away[n] = is ? 0.001 : 0; if (!is) net.auto[n] = false; },
    hostAway: function () { say('The host has stepped away'); },
    background: function (dt) { hostStep(dt); },
    message: function (n, m) { if (n >= 0) fromGuest(n, m); else if (m.t === 's') fromHost(m); }
  });

  // For Trail Crew's campsites: how many of the four badges the crew has bought.
  var all = false; // Once they're all home, the count stays there.
  if (visit) room.hook({ view: '#view', begin: function (level) { visit = level; }, progress: function () { var n = v && v.collected ? v.collected.length : 0; all = all || n === 4; return all ? 4 : n; } });

  // A controller moves between whatever can be pressed, A presses it and Menu pauses.
  function seen(all) { return [].filter.call(all, function (b) { return !b.disabled && b.getClientRects().length; }); }
  function choices() {
    if (!$('sheet').hidden) return seen($('sheet').querySelectorAll('button'));
    if (!$('panel').hidden) return seen($('panel').querySelectorAll('button, a, input'));
    return seen(root.querySelectorAll('#bar button, #market button, #hand button, #end'));
  }
  if (window.CONVOY_PAD) window.CONVOY_PAD.start({
    choices: choices,
    first: function () { var all = choices(); return (state === 'playing' && !open && seen($('hand').children)[0]) || all[0]; },
    press: function (i) {
      SOUND.wake();
      if (i === 9) { if (state === 'paused') resume(); else pause(); return true; }
      if (i === 1) { if (open) closeSheet(); else if (state === 'paused') resume(); else if (picking) endTurn(); return true; }
      if (i === 3 && state === 'playing' && !open) { endTurn(); return true; }
      return false;
    },
    lost: function () { if (!net) pause(); }
  });

  if (window.CONVOY_MUSIC) window.CONVOY_MUSIC.start({
    game: 'trail-badges', muted: SOUND.muted, mute: mute, pause: pause,
    // Quieter while the device changes hands and once it's over, and none before a game or while paused.
    level: function () { return state === 'playing' ? 1 : state === 'pass' || state === 'over' ? 0.5 : 0; }
  });

  menu(); room.enter();

  // For tests
  window.BADGES_GAME = {
    get state() { return state; }, get room() { return room; }, get net() { return net; }, get sim() { return g; }, get view() { return v; }, get seat() { return seat; }, names: function () { return names.slice(); },
    // Lets a computer play the turn of whoever is here, then ends it. Alone, computers' turns are hurried through too.
    auto: function (plan) {
      if (g && !net && state === 'playing' && !g.over && seats[g.turn] !== null) { while (state === 'playing' && !g.over && seats[g.turn] !== null) computerStep(); return true; }
      if (!can()) return false;
      for (var n = 0; g && n < 40; n++) { var step = BOT.next(g, seat, plan || 'ranger'); if (!step || step.do === 'end') break; if (!BOT.act(g, seat, step)) break; }
      if (!guest() && g.over) { finish(); return true; }
      render(); turnAt = -1e9; endTurn(); return true;
    },
    render: render, begin: begin
  };
})();
