// Chat and voice for a group, in the shell (party.html). Everyone in a group is in the chat straight away, and hears
// whoever's talking. A microphone is only used once someone taps Join voice. The front page has room for it beside the
// group (#group-talk), and everywhere else it's a button that opens it over the game.
//
// The group's host keeps the list of who's in the call and passes connection details along (the "hub"). Everyone in the
// call then connects to everyone else with plain WebRTC, carrying voice and chat. Connections go through our relay, so
// people in the call don't see each other's internet address, unless both ends of one have chosen to connect directly.
// None of it touches the game's own connections, which start again on every page.
window.CONVOY_TALK = function (o) {
  'use strict';
  var HUB = 'letsconvoy-talk-', STORE = 'convoy-call', MOST = 8, LONGEST = 500;
  var group = null, admitted = {}, places = {}, peer = null, hub = null, guests = {}, ids = {}, me = -1, roster = [], retry = 0, live = 0;
  var born = Math.random().toString(36).slice(2, 10), inCall = false, mic = null, muted = false, held = false, pairs = {}, lines = [], unread = 0;
  var relay = [], each = {}, talking = {}, quietAt = 0, view = 'call', open = false, note = '';
  var set = { mic: '', speaker: '', ptt: false, key: 'KeyY', noise: true, echo: true, volume: 1, direct: false, side: null };
  try { Object.assign(set, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) {}
  function save() { try { localStorage.setItem(STORE, JSON.stringify(set)); } catch (e) {} }
  // People go by their high score initials (scores.js keeps them), and are Friend 1, 2 and so on until they give some.
  function initials(v) { return typeof v === 'string' && /^[A-Z0-9]{3}$/.test(v) ? v : ''; }
  var given = '', told = '';
  function myName() { try { return initials(JSON.parse(localStorage.getItem('high-scores-name'))) || given; } catch (e) { return given; } }
  function callMe(v) { given = v; try { localStorage.setItem('high-scores-name', JSON.stringify(v)); } catch (e) {} report(); draw(); }
  var docked = false; // The panel is sitting in the page's own space for it, rather than over the page

  // ---------- Finding each other ----------

  // The game says which group this page is in, or null when there isn't one any more.
  function update(g) {
    if (!g) { if (group) end(); return; }
    if (group && (group.code !== g.code || group.host !== g.host)) end();
    var fresh = !group; group = g;
    if (g.host) {
      g.keys.forEach(function (k) { admitted[k] = true; }); // A friend is briefly missing while their page changes, so nobody is forgotten.
      Object.keys(guests).forEach(function (id) { if (g.barred.indexOf(guests[id].key) >= 0) dismiss(guests[id], 'removed'); });
    }
    if (fresh) { connect(); draw(); } else publish(); // The group list may have numbered people differently
  }
  function end(why) {
    live++; clearTimeout(retry); leave(); trouble = ''; full = false; misses = 0; group = null; admitted = {}; places = {}; ids = {}; roster = []; me = -1; note = why || '';
    Object.keys(guests).forEach(function (id) { dismiss(guests[id], 'ended'); });
    var old = peer; peer = hub = null; guests = {}; if (old) setTimeout(function () { old.destroy(); }, 500);
    open = false; draw();
  }
  function options() {
    var server = window.CONVOY_SERVER;
    return Promise.all([server.meet(group.code), window.CONVOY_TALK_ICE ? Promise.resolve(window.CONVOY_TALK_ICE.servers) : server.relay().catch(function () { return []; })]).then(function (got) {
      relay = got[1];
      return Object.assign({ debug: 0 }, got[0].options, window.CONVOY_ONLINE_SERVICE, { config: ice(false, true) });
    });
  }
  // Relay only, unless both ends chose otherwise. The first try asks for one port on the relay, not two.
  function ice(direct, everyWay) {
    var test = window.CONVOY_TALK_ICE;
    var servers = relay.map(function (s) {
      var urls = [].concat(s.urls).filter(function (u) { return direct || !/^stun:/.test(u); });
      if (!everyWay && urls.some(function (u) { return /transport=udp/.test(u); })) urls = urls.filter(function (u) { return !/transport=tcp/.test(u); });
      return Object.assign({}, s, { urls: urls });
    }).filter(function (s) { return s.urls.length; });
    return { iceServers: servers, iceTransportPolicy: test ? test.policy : direct ? 'all' : 'relay', bundlePolicy: 'max-bundle' };
  }
  // Why a call isn't connecting, in words. The relay says when it has no room.
  var full = false, trouble = '', misses = 0;
  var FULL = 'The call relay is full right now, so not everyone can be connected. Trying again in a minute.';
  var STUCK = 'Couldn’t connect the call. The relay may be full, or a network may be blocking it. Trying again in a minute.'; // The other end's trouble can't be told apart
  function watchFull(pc) { pc.addEventListener('icecandidateerror', function (e) { if (e.errorCode === 486 || e.errorCode === 508) full = true; }); }
  function stuck() { trouble = full ? FULL : STUCK; draw(); }
  function better() { if (trouble && Object.keys(pairs).every(function (id) { return pairs[id].pc.connectionState === 'connected'; })) { trouble = ''; full = false; } }
  function later(f, ms) { var mine = live; clearTimeout(retry); retry = setTimeout(function () { if (mine === live && group) f(); }, ms || 2000); }
  function connect() {
    var mine = ++live;
    options().then(function (opts) {
      if (mine !== live || !group) return;
      if (!relay.length && !window.CONVOY_TALK_ICE && !set.direct) { note = 'Voice and chat aren’t available right now.'; draw(); later(connect, 30000); return; }
      note = ''; if (peer) peer.destroy();
      var own = peer = group.host ? new window.Peer(HUB + group.code, opts) : new window.Peer(opts);
      own.on('open', function () { if (mine !== live || own !== peer) return; if (group.host) { me = 0; publish(); join(); } else dial(); draw(); });
      own.on('connection', function (c) { if (mine === live && group.host) greet(c); else c.close(); });
      own.on('disconnected', function () { if (mine === live && own === peer) setTimeout(function () { if (!own.destroyed && own.disconnected) own.reconnect(); }, 1500); });
      own.on('error', function (e) { if (mine !== live || own !== peer) return; if (!group.host && e.type === 'peer-unavailable') { hub = null; later(dial); } else if (!own.open) later(connect, 3000); });
    });
  }

  // The host's end. ids keeps everyone's number, so a friend who comes back is the same person.
  function greet(c) {
    var guest = { c: c, key: '', id: -1, born: '', name: '', on: false, muted: false, direct: false };
    if (c.peerConnection) { watchFull(c.peerConnection); c.peerConnection.addEventListener('icecandidateerror', function (e) { if (e.errorCode === 486 || e.errorCode === 508) stuck(); }); }
    c.on('open', function () { trouble = ''; full = false; draw(); });
    c.on('data', function (m) {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello' && guest.id < 0) {
        var key = String(m.key || '').slice(0, 60);
        if (group.barred.indexOf(key) >= 0 || !admitted[key] || Object.keys(guests).length >= MOST) { dismiss(guest, group.barred.indexOf(key) >= 0 ? 'removed' : 'wait'); return; }
        if (ids[key] === undefined) { var want = m.id | 0, taken = Object.keys(ids).map(function (k) { return ids[k]; }); if (want < 1 || want > 99 || taken.indexOf(want) >= 0) for (want = 1; taken.indexOf(want) >= 0; want++); ids[key] = want; }
        guest.key = key; guest.id = ids[key];
        if (guests[guest.id]) guests[guest.id].c.close();
        guests[guest.id] = guest; send(c, { t: 'you', id: guest.id });
      }
      if (guest.id < 0 || guests[guest.id] !== guest) return;
      if (m.t === 'hello' || m.t === 'state') { guest.born = String(m.born).slice(0, 12); guest.name = initials(m.name); guest.on = m.on === true; guest.muted = m.muted === true; guest.direct = m.direct === true; publish(); }
      if (m.t === 'sig') { var to = m.to | 0; if (to === 0) signal(guest.id, m.s); else if (guests[to]) send(guests[to].c, { t: 'sig', from: guest.id, s: m.s }); }
    });
    c.on('close', function () { if (guests[guest.id] === guest) { delete guests[guest.id]; publish(); } });
  }
  function dismiss(guest, why) { send(guest.c, { t: 'no', why: why }); if (guests[guest.id] === guest) delete guests[guest.id]; setTimeout(function () { guest.c.close(); }, 300); publish(); }
  function mine() { told = myName(); return { id: me, born: born, name: told, on: inCall, muted: silent(), direct: set.direct }; }
  function publish() {
    if (!group || !group.host || me !== 0) return;
    roster = [mine()].concat(Object.keys(guests).map(function (id) { var g = guests[id]; place(g.key); return Object.assign({}, places[g.key], { id: g.id, born: g.born, name: g.name, on: g.on, muted: g.muted, direct: g.direct }); }));
    Object.keys(guests).forEach(function (id) { send(guests[id].c, { t: 'roster', list: roster }); });
    settle(); draw();
  }

  // The number the group's own list gives them. Kept while they're between pages.
  function place(key) { var order = group.order || [], i = order.indexOf(key); if (i >= 0) places[key] = { n: i + 1, many: order.length > 1 }; }

  // A guest's end. Calls already made carry on if the hub goes quiet, such as while the host is in another app.
  function dial() {
    if (!group || group.host || !peer || !peer.open) return;
    var c = peer.connect(HUB + group.code, { reliable: true, serialization: 'json' });
    if (!c) { later(dial); return; }
    var opened = false; later(function () { if (++misses >= 2) stuck(); dial(); }, 8000);
    if (c.peerConnection) watchFull(c.peerConnection);
    c.on('open', function () { opened = true; misses = 0; trouble = ''; full = false; clearTimeout(retry); hub = c; send(c, Object.assign(mine(), { t: 'hello', key: group.key })); });
    c.on('data', function (m) {
      if (!m || typeof m !== 'object' || hub !== c) return;
      if (m.t === 'you') { me = m.id | 0; if (inCall) report(); else join(); }
      if (m.t === 'roster' && Array.isArray(m.list)) { roster = m.list.slice(0, MOST + 1); settle(); draw(); }
      if (m.t === 'sig') signal(m.from | 0, m.s);
      if (m.t === 'no') { hub = null; c.close(); if (m.why === 'removed') end('The host removed you from the group.'); else if (m.why === 'ended') end(); else later(dial, 3000); }
    });
    c.on('close', function () { if (hub === c || !opened) { hub = null; later(dial); } });
  }
  function report() { if (!group) return; if (group.host) publish(); else if (hub) send(hub, Object.assign(mine(), { t: 'state' })); }
  function send(c, m) { if (c && c.open) try { c.send(m); } catch (e) {} }
  function pass(to, s) { if (!group) return; if (group.host) { if (guests[to]) send(guests[to].c, { t: 'sig', from: 0, s: s }); } else send(hub, { t: 'sig', to: to, s: s }); }

  // ---------- The call ----------

  function member(id) { return roster.filter(function (r) { return r.id === id; })[0]; }
  function both(r) { return set.direct && r.direct; }
  // Makes the connections match the list. The one with the lower number calls.
  function settle() {
    var want = {};
    if (inCall && me >= 0) roster.forEach(function (r) { if (r.id !== me && r.on) want[r.id] = r.born + both(r); });
    Object.keys(pairs).forEach(function (id) { if (want[id] !== pairs[id].stamp) drop(id); });
    Object.keys(want).forEach(function (id) { if (!pairs[id] && me < +id) call(+id, 0); });
  }
  function pair(id, nonce, tries) {
    var r = member(id); if (!r) return null;
    drop(id);
    var pc = new RTCPeerConnection(ice(both(r), tries > 0)), p = pairs[id] = { id: id, pc: pc, nonce: nonce, stamp: r.born + both(r), tries: tries, chat: null, sender: null, audio: null, early: [], queue: Promise.resolve(), sick: 0 };
    watchFull(pc);
    pc.onicecandidate = function (e) { if (e.candidate && pairs[id] === p) pass(id, { n: p.nonce, ice: e.candidate.toJSON() }); };
    pc.ontrack = function (e) {
      if (pairs[id] !== p) return;
      p.audio = new Audio(); p.audio.autoplay = true; p.audio.srcObject = new MediaStream([e.track]); loudness(p); hear(p);
    };
    pc.onconnectionstatechange = function () {
      if (pairs[id] !== p) return;
      clearTimeout(p.sick);
      if (pc.connectionState === 'failed') again(p); else if (pc.connectionState === 'disconnected') p.sick = setTimeout(function () { again(p); }, 5000);
      if (pc.connectionState === 'connected') better();
      draw();
    };
    p.sick = setTimeout(function () { if (pc.connectionState !== 'connected') again(p); }, 15000);
    return p;
  }
  // Two quick tries, then it says why and waits a minute, so a full relay isn't asked over and over.
  function again(p) {
    if (pairs[p.id] !== p) return;
    function redo() { if (pairs[p.id] !== p) return; if (me < p.id) call(p.id, Math.min(p.tries + 1, 5)); else pass(p.id, { again: p.nonce }); }
    clearTimeout(p.sick);
    if (p.tries < 1 && !full) { redo(); return; }
    stuck(); p.pc.close(); p.sick = setTimeout(function () { full = false; redo(); }, 60000); // Closing gives back what it held on the relay
  }
  function wire(p, chat) {
    p.chat = chat;
    chat.onopen = draw;
    chat.onmessage = function (e) { if (pairs[p.id] === p && typeof e.data === 'string') add(p.id, e.data.slice(0, LONGEST)); };
  }
  function voice(p, transceiver) {
    p.sender = transceiver.sender; transceiver.direction = 'sendrecv';
    if (mic) p.sender.replaceTrack(mic.getAudioTracks()[0]).catch(function () {});
  }
  // Opus stops sending while you're quiet.
  function lean(d) { return { type: d.type, sdp: d.sdp.replace(/useinbandfec=1/g, 'useinbandfec=1;usedtx=1') }; }
  function call(id, tries) {
    var p = pair(id, Math.random().toString(36).slice(2, 8), tries); if (!p) return;
    wire(p, p.pc.createDataChannel('chat'));
    voice(p, p.pc.addTransceiver('audio', { direction: 'sendrecv' }));
    p.queue = p.pc.createOffer().then(function (d) { return p.pc.setLocalDescription(lean(d)); }).then(function () { if (pairs[id] === p) pass(id, { n: p.nonce, sdp: p.pc.localDescription.toJSON(), tries: tries }); }).catch(function () {});
  }
  function signal(from, s) {
    if (!inCall || !s || typeof s !== 'object') return;
    var p = pairs[from];
    if (s.again) { if (p && p.nonce === s.again && me < from) call(from, Math.min(p.tries + 1, 5)); return; }
    if (s.sdp && s.sdp.type === 'offer') {
      if (me < from) return;
      p = pair(from, String(s.n), s.tries | 0); if (!p) return;
      p.pc.ondatachannel = function (e) { wire(p, e.channel); };
      p.queue = p.pc.setRemoteDescription(s.sdp).then(function () {
        voice(p, p.pc.getTransceivers()[0]); flush(p);
        return p.pc.createAnswer();
      }).then(function (d) { return p.pc.setLocalDescription(lean(d)); }).then(function () { if (pairs[from] === p) pass(from, { n: p.nonce, sdp: p.pc.localDescription.toJSON() }); }).catch(function () {});
      return;
    }
    if (!p || p.nonce !== s.n) return;
    if (s.sdp) p.queue = p.queue.then(function () { return p.pc.setRemoteDescription(s.sdp); }).then(function () { flush(p); }).catch(function () {});
    else if (s.ice) { if (p.pc.remoteDescription) p.pc.addIceCandidate(s.ice).catch(function () {}); else p.early.push(s.ice); }
  }
  function flush(p) { p.early.splice(0).forEach(function (c) { p.pc.addIceCandidate(c).catch(function () {}); }); }
  function drop(id) {
    var p = pairs[id]; if (!p) return;
    delete pairs[id]; delete talking[id]; clearTimeout(p.sick); p.pc.close(); if (p.audio) p.audio.srcObject = null;
  }
  var deaf = false; // The browser wants a tap before it plays anyone
  function hear(p) { p.audio.play().then(function () {}, function () { deaf = true; draw(); }); }
  function loudness(p) { if (!p.audio) return; p.audio.volume = Math.max(0, Math.min(1, set.volume * (each[p.id] === undefined ? 1 : each[p.id]))); p.audio.muted = each[p.id] === 0; /* iPhones ignore volume, but not this */ if (set.speaker && p.audio.setSinkId) p.audio.setSinkId(set.speaker).catch(function () {}); }

  function getMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('none'));
    var want = { echoCancellation: set.echo, noiseSuppression: set.noise, autoGainControl: true };
    if (set.mic) want.deviceId = { ideal: set.mic };
    return navigator.mediaDevices.getUserMedia({ audio: want }).then(function (stream) {
      if (!inCall) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      stopMic(); mic = stream; gate();
      Object.keys(pairs).forEach(function (id) { if (pairs[id].sender) pairs[id].sender.replaceTrack(stream.getAudioTracks()[0]).catch(function () {}); });
    });
  }
  function stopMic() { if (mic) mic.getTracks().forEach(function (t) { t.stop(); }); mic = null; }
  function silent() { return !mic || muted || set.ptt && !held; }
  function gate() { if (mic) mic.getAudioTracks()[0].enabled = !silent(); }
  function changed() { gate(); report(); draw(); }
  // Into the chat, listening. Voice is its own step, so nobody's microphone comes on by itself.
  function join() {
    if (!group || inCall) return;
    inCall = true; muted = false; note = '';
    changed(); settle();
  }
  function speak() {
    muted = false; note = '';
    getMic().then(changed, function () { note = 'The browser didn’t allow the microphone. You can still listen and type.'; draw(); });
  }
  function quiet() {
    held = false; stopMic();
    Object.keys(pairs).forEach(function (id) { if (pairs[id].sender) pairs[id].sender.replaceTrack(null).catch(function () {}); });
    changed();
  }
  function leave() {
    var was = inCall; inCall = false; held = false; stopMic(); Object.keys(pairs).forEach(drop); trouble = ''; full = false; lines = []; unread = 0; deaf = false; hush(false); said();
    if (was) report();
    draw();
  }
  function add(from, text) {
    lines.push({ who: name(from), text: text }); if (lines.length > 100) lines.shift();
    if (!(open || docked) || view !== 'call') { unread++; if (from !== me && !docked) said(name(from), text); }
    draw();
  }
  function type(text) {
    text = text.trim().slice(0, LONGEST); if (!text) return;
    Object.keys(pairs).forEach(function (id) { var c = pairs[id].chat; if (c && c.readyState === 'open') try { c.send(text); } catch (e) {} });
    add(me, text);
  }

  // Who's talking, and quieter game sound while they are.
  function hush(is) { try { var m = o.page().CONVOY_MUSIC; if (m && m.hush) m.hush(is); } catch (e) {} }
  setInterval(function () {
    if (!inCall) return;
    var all = Object.keys(pairs).map(function (id) {
      return pairs[id].pc.getStats().then(function (stats) {
        var them = 0, us = 0;
        stats.forEach(function (s) { if (s.type === 'inbound-rtp') them = Math.max(them, s.audioLevel || 0); if (s.type === 'media-source') us = Math.max(us, s.audioLevel || 0); });
        return [id, them, us];
      }, function () { return [id, 0, 0]; });
    });
    Promise.all(all).then(function (got) {
      if (!inCall) return;
      var now = {}, was = Object.keys(talking).sort() + '';
      got.forEach(function (g) { if (g[1] > 0.02) now[g[0]] = true; if (g[2] > 0.02 && !silent()) now[me] = true; });
      talking = now; if (Object.keys(now).length) quietAt = performance.now() + 900;
      hush(performance.now() < quietAt);
      if (Object.keys(now).sort() + '' !== was) draw();
    }).catch(function () {});
  }, 250);

  // ---------- What's on screen ----------

  var PATHS = {
    call: 'M5 3h3l1.5 4-2 1.5a10 10 0 0 0 4 4l1.5-2 4 1.5v3a2 2 0 0 1-2 2A13 13 0 0 1 3 5a2 2 0 0 1 2-2z',
    mic: 'M10 2a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM4.5 9.500a5.5 5.500 0 0 0 11 0M10 15v3', off: 'M3 3l14 14',
    gear: 'M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10 2v3M10 15v3M2 10h3M15 10h3M4.500 4.500l2 2M13.500 13.500l2 2M15.500 4.500l-2 2M6.500 13.500l-2 2',
    shut: 'M5 5l10 10M15 5L5 15', back: 'M12 4l-6 6 6 6'
  };
  function icon() { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); [].forEach.call(arguments, function (n) { var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PATHS[n]); s.appendChild(p); }); return s; }
  function make(tag, cls, words, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (words) e.textContent = words; if (tag === 'button') e.type = 'button'; if (parent) parent.appendChild(e); return e; }
  function button(cls, words, parent, f, label) { var b = make('button', cls, words, parent); b.addEventListener('click', f); if (label) { b.setAttribute('aria-label', label); b.title = label; } return b; }
  function back() { try { o.page().focus(); } catch (e) {} }

  var chip = button('talk-chip', '', o.box, function () { if (dragged) return; open = !open; view = 'call'; if (open) { unread = 0; said(); } draw(); if (!open) back(); }, 'Chat and voice');
  // While it's a bubble, new messages drift past over the page. They still count as unread until it's opened.
  var stream = make('ol', 'talk-stream', '', o.box); stream.setAttribute('role', 'log');
  function said(who, words) {
    if (!who) { stream.textContent = ''; return; }
    var li = make('li', '', '', stream); make('b', '', who, li); make('span', '', words, li);
    while (stream.children.length > 4) stream.firstChild.remove();
    setTimeout(function () { li.remove(); }, 8000);
  }
  var panel = make('section', 'talk-panel', '', o.box); panel.hidden = true;
  var head = make('header', '', '', panel), title = make('h2', '', '', head);
  var gear = button('talk-icon', '', head, function () { view = view === 'call' ? 'settings' : 'call'; if (view === 'call') unread = 0; draw(); if (view === 'settings') settings(); });
  var shut = button('talk-icon talk-shut', '', head, function () { open = false; draw(); back(); }, 'Close'); shut.appendChild(icon('shut'));
  var status = make('p', 'talk-note', '', panel); status.setAttribute('role', 'status');
  var who = make('form', 'talk-name', '', panel), whoBox = initialsBox(make('label', '', 'Your initials', who)); make('button', 'talk-quiet', 'Use', who).type = 'submit';
  who.addEventListener('submit', function (e) { e.preventDefault(); if (initials(whoBox.value)) { callMe(whoBox.value); back(); } else whoBox.focus(); });
  function initialsBox(label) {
    var i = make('input', '', '', label); i.maxLength = 3; i.autocomplete = 'off'; i.autocapitalize = 'characters'; i.spellcheck = false;
    i.addEventListener('input', function () { i.value = i.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    return i;
  }
  var main = make('div', 'talk-main', '', panel), people = make('ul', 'talk-people', '', main), log = make('ol', 'talk-log', '', main);
  log.setAttribute('aria-live', 'polite');
  var form = make('form', 'talk-say', '', main), box = make('input', '', '', form); box.maxLength = LONGEST; box.placeholder = 'Say something'; box.setAttribute('aria-label', 'Message'); box.enterKeyHint = 'send';
  var sendButton = make('button', 'talk-quiet', 'Send', form); sendButton.type = 'submit';
  sendButton.addEventListener('mousedown', function (e) { e.preventDefault(); }); // Or the keyboard shuts, and the button moves before the tap lands
  form.addEventListener('submit', function (e) { e.preventDefault(); type(box.value); box.value = ''; });
  // A phone on its side has no room above its keyboard, so typing waits until it's upright (the styles choose which shows)
  var turn = make('p', 'talk-turn', 'Turn your phone upright to type.', main);
  var bar = make('div', 'talk-bar', '', main);
  var joinButton = button('talk-main-button', 'Join voice', bar, speak);
  var mute = button('talk-quiet', '', bar, function () { muted = !muted; changed(); });
  var hold = make('button', 'talk-main-button talk-hold', 'Hold to talk', bar);
  var hearButton = button('talk-main-button', 'Tap to hear', bar, function () { deaf = false; Object.keys(pairs).forEach(function (id) { if (pairs[id].audio) hear(pairs[id]); }); draw(); });
  var leaveButton = button('talk-quiet', 'Leave voice', bar, quiet);
  var more = make('div', 'talk-settings', '', panel);
  function press(is) { if (held === is) return; held = is; changed(); }
  hold.addEventListener('pointerdown', function (e) { e.preventDefault(); try { hold.setPointerCapture(e.pointerId); } catch (x) {} press(true); });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(function (n) { hold.addEventListener(n, function () { press(false); }); });

  // A phone's keyboard covers the page without resizing it, and scrolls the top away. While typing, the panel fits what's left.
  function fit() {
    var seen = window.visualViewport; if (!seen) return;
    // Safari on a phone doesn't always admit the window is any shorter than the page, so on a touch screen typing is enough.
    var covered = box.ownerDocument.activeElement === box && (seen.height < innerHeight - 100 || window.matchMedia('(hover: none) and (pointer: coarse)').matches);
    // Docked, the panel is in the page inside, which can't tell the keyboard is up. So it's placed from out here.
    var frame = docked && box.ownerDocument.defaultView.frameElement, above = frame ? frame.getBoundingClientRect().top : 0;
    panel.classList.toggle('typing', covered && !!frame);
    panel.style.top = covered ? seen.offsetTop - above + 4 + 'px' : ''; panel.style.bottom = covered ? 'auto' : ''; panel.style.height = covered ? seen.height - 8 + 'px' : '';
    panel.classList.toggle('cramped', covered && seen.height < 320);
    if (covered) log.scrollTop = log.scrollHeight;
  }
  if (window.visualViewport) ['resize', 'scroll'].forEach(function (n) { window.visualViewport.addEventListener(n, fit); });
  // The keyboard slides up after the box has focus, and Safari may scroll without saying so, so keep looking while typing.
  var looking = 0;
  box.addEventListener('focus', function () { clearInterval(looking); looking = setInterval(fit, 150); fit(); });
  box.addEventListener('blur', function () { clearInterval(looking); setTimeout(fit, 0); });

  // The talk key works while you're playing too, so it listens to the page inside as well.
  function keys(w) {
    w.addEventListener('keydown', function (e) { if (inCall && set.ptt && e.code === set.key && !e.repeat && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) press(true); });
    w.addEventListener('keyup', function (e) { if (e.code === set.key) press(false); });
    w.addEventListener('blur', function () { press(false); });
  }
  keys(window);

  // The chip can be dragged up and down either side, so it never has to cover a game's buttons.
  var dragged = false, grab = null, home = { right: true, y: 0.86 }, spot = home; // Where a thumb expects a bubble
  function seat() { var s = set.side || spot; chip.style.top = 'calc(' + Math.round(Math.max(0.02, Math.min(0.9, s.y)) * 100) + '%)'; o.box.classList.toggle('right', !!s.right); }
  // Until someone has put it somewhere, the button moves itself off any button or card the game shows under it.
  function dodge() {
    if (!group || set.side || open || grab) return;
    var d; try { d = o.page().document; } catch (e) { return; }
    var busy = [].map.call(d.querySelectorAll('button, a[href], input, select, #the-code'), function (el) {
      var r = el.getBoundingClientRect(); if (!r.width) return null;
      var top = d.elementFromPoint(Math.max(0, Math.min(innerWidth - 1, r.left + r.width / 2)), Math.max(0, Math.min(innerHeight - 1, r.top + r.height / 2)));
      return top && (top === el || el.contains(top)) ? r : null; // Hidden, or under a panel
    }).filter(Boolean);
    if (d.getElementById('games')) { if (spot !== home) { spot = home; seat(); } return; } // The front page scrolls, so anywhere else would only be in the way of something
    function free(spot) {
      var x = spot.right ? innerWidth - 56 : 4, y = spot.y * innerHeight;
      return !busy.some(function (r) { return r.left < x + 52 && r.right > x && r.top < y + 52 && r.bottom > y; });
    }
    var next = null; // Home again as soon as there's room there, and home too where everything can be pressed, like the front page
    [home.y, 0.7, 0.55, 0.4, 0.25, 0.15, 0.08].some(function (y) { return [true, false].some(function (right) { var s = { right: right, y: y }; if (free(s)) next = s; return !!next; }); });
    next = next || home; if (next.y !== spot.y || next.right !== spot.right) { spot = next; seat(); }
  }
  setInterval(dodge, 700);
  setInterval(function () { if (group && myName() !== told) { report(); draw(); } }, 1000); // They may have been given at the end of a game
  chip.addEventListener('pointerdown', function (e) { grab = { x: e.clientX, y: e.clientY }; dragged = false; try { chip.setPointerCapture(e.pointerId); } catch (x) {} });
  chip.addEventListener('pointermove', function (e) { if (!grab || !dragged && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 8) return; dragged = true; set.side = { right: e.clientX > innerWidth / 2, y: (e.clientY - 26) / innerHeight }; seat(); });
  chip.addEventListener('pointerup', function () { grab = null; if (dragged) { save(); setTimeout(function () { dragged = false; }, 0); } });
  chip.addEventListener('pointercancel', function () { grab = null; });

  var drawn;
  function name(id) {
    if (id === me) return 'You';
    var r = member(id); if (r && initials(r.name)) return r.name;
    if (id === 0) return 'Host';
    return r && r.n ? 'Friend' + (r.many ? ' ' + (r.n | 0) : '') : 'Friend ' + id;
  }
  function draw() {
    o.box.hidden = !group;
    if (!group) { if (docked) panel.hidden = true; return; }
    var on = roster.filter(function (r) { return r.on; }), voices = on.filter(function (r) { return !r.muted; }), someone = Object.keys(talking).length;
    chip.textContent = ''; chip.appendChild(inCall ? silent() ? icon('mic', 'off') : icon('mic') : icon('call'));
    if (voices.length) make('span', 'talk-count', String(voices.length), chip);
    chip.hidden = docked;
    if (unread) make('span', 'talk-unread', unread > 9 ? '9+' : String(unread), chip);
    chip.classList.toggle('in', !!mic); chip.classList.toggle('talking', !!someone); chip.classList.toggle('news', unread > 0);
    var up = open || docked; if (up && panel.hidden) drawn = null; panel.hidden = !up; panel.classList.toggle('docked', docked); shut.hidden = docked; chip.setAttribute('aria-expanded', String(open));
    title.textContent = view === 'settings' ? 'Voice settings' : 'Chat';
    gear.textContent = ''; gear.appendChild(icon(view === 'settings' ? 'back' : 'gear')); gear.setAttribute('aria-label', view === 'settings' ? 'Back to the chat' : 'Settings');
    main.hidden = view !== 'call'; more.hidden = view !== 'settings'; who.hidden = view !== 'call' || !!myName();
    status.textContent = note || trouble || (!inCall ? 'Connecting…' : '');
    status.hidden = !status.textContent || view !== 'call';
    if (trouble && !open) make('span', 'talk-unread', '!', chip);
    people.textContent = ''; people.hidden = !inCall;
    if (inCall) on.forEach(function (r) {
      var p = pairs[r.id], li = make('li', talking[r.id] ? 'talking' : '', '', people);
      li.appendChild(r.id === me ? silent() ? icon('mic', 'off') : icon('mic') : r.muted ? icon('mic', 'off') : icon('mic'));
      make('span', '', name(r.id) + (r.id !== me && (!p || p.pc.connectionState !== 'connected') ? ', connecting' : ''), li);
    });
    log.hidden = form.hidden = turn.hidden = !inCall;
    // Only when there's something new, so someone reading back isn't pulled to the bottom every time a voice starts.
    var last = lines[lines.length - 1];
    if (last !== drawn || !last) {
      drawn = last; log.textContent = '';
      lines.forEach(function (l) { var li = make('li', '', '', log); make('b', '', l.who, li); make('span', '', l.text, li); });
      log.scrollTop = log.scrollHeight;
    }
    joinButton.hidden = !!mic; joinButton.disabled = !inCall;
    mute.hidden = !mic || set.ptt; mute.textContent = muted ? 'Unmute' : 'Mute'; mute.setAttribute('aria-pressed', String(muted));
    hold.hidden = !set.ptt || !mic; hold.classList.toggle('on', held);
    hearButton.hidden = !deaf; leaveButton.hidden = !mic;
  }

  // ---------- Settings ----------

  var picking = '';
  function row(words, control) { var l = make('label', '', '', more); make('span', '', words, l); l.appendChild(control); return control; }
  function select(words, list, value, f) {
    var s = make('select'); list.forEach(function (x) { var option = make('option', '', x[1], s); option.value = x[0]; }); s.value = value;
    if (s.selectedIndex < 0) s.selectedIndex = 0;
    s.addEventListener('change', function () { f(s.value); save(); }); return row(words, s);
  }
  function tickbox(words, value, f) { var i = make('input'); i.type = 'checkbox'; i.checked = value; i.addEventListener('change', function () { f(i.checked); save(); }); return row(words, i); }
  function remic() { if (inCall && mic) getMic().then(changed, function () {}); }
  function settings() {
    var media = navigator.mediaDevices;
    (media && media.enumerateDevices ? media.enumerateDevices() : Promise.resolve([])).then(function (all) {
      if (view !== 'settings') return;
      more.textContent = '';
      var called = initialsBox(make('label', '', 'Your initials', more)); called.value = myName(); called.addEventListener('change', function () { if (initials(called.value)) callMe(called.value); });
      function of(kind, words) { return [['', 'Default']].concat(all.filter(function (d) { return d.kind === kind && d.deviceId && d.deviceId !== 'default'; }).map(function (d, i) { return [d.deviceId, d.label || words + ' ' + (i + 1)]; })); }
      select('Microphone', of('audioinput', 'Microphone'), set.mic, function (v) { set.mic = v; remic(); });
      var meter = make('meter'); meter.max = 0.5; row('Mic level', meter);
      var timer = setInterval(function () {
        if (!meter.isConnected || view !== 'settings' || !(open || docked)) { clearInterval(timer); return; }
        var p = Object.keys(pairs).map(function (id) { return pairs[id]; })[0];
        if (p) p.pc.getStats().then(function (stats) { stats.forEach(function (s) { if (s.type === 'media-source') meter.value = s.audioLevel || 0; }); });
      }, 200);
      if (window.HTMLMediaElement && HTMLMediaElement.prototype.setSinkId && of('audiooutput', 'Speaker').length > 1) select('Speaker', of('audiooutput', 'Speaker'), set.speaker, function (v) { set.speaker = v; Object.keys(pairs).forEach(function (id) { loudness(pairs[id]); }); });
      var volume = make('input'); volume.type = 'range'; volume.min = 0; volume.max = 100; volume.value = set.volume * 100;
      volume.addEventListener('input', function () { set.volume = volume.value / 100; save(); Object.keys(pairs).forEach(function (id) { loudness(pairs[id]); }); }); row('Call volume', volume);
      roster.filter(function (r) { return r.on && r.id !== me; }).forEach(function (r) {
        var one = make('input'); one.type = 'range'; one.min = 0; one.max = 100; one.value = (each[r.id] === undefined ? 1 : each[r.id]) * 100;
        one.addEventListener('input', function () { each[r.id] = one.value / 100; if (pairs[r.id]) loudness(pairs[r.id]); }); row(name(r.id) + '’s volume', one);
      });
      select('Talking', [['', 'Open mic'], ['1', 'Push to talk']], set.ptt ? '1' : '', function (v) { set.ptt = !!v; held = false; changed(); settings(); });
      if (set.ptt) { var key = make('button', 'talk-quiet', picking || set.key.replace(/^Key|^Digit/, '')); key.type = 'button'; row('Talk key', key);
        key.addEventListener('click', function () { key.textContent = 'Press a key'; key.addEventListener('keydown', function once(e) { e.preventDefault(); key.removeEventListener('keydown', once); if (e.code !== 'Escape') { set.key = e.code; save(); } settings(); }); }); }
      tickbox('Noise suppression', set.noise, function (v) { set.noise = v; remic(); });
      tickbox('Echo cancellation', set.echo, function (v) { set.echo = v; remic(); });
      var advanced = make('details', '', '', more); make('summary', '', 'Advanced', advanced); advanced.open = set.direct;
      var label = make('label', '', '', advanced), direct = make('input', '', '', label); direct.type = 'checkbox'; direct.checked = set.direct; make('span', '', 'Connect directly', label);
      make('p', '', 'Skips our relay with anyone who has also turned this on. The two of you can then see each other’s internet address, which shows roughly where you are. Only use it with people you know.', advanced);
      direct.addEventListener('change', function () { set.direct = direct.checked; save(); report(); settle(); });
    });
  }

  // The front page keeps a space for it beside the group. Leaving that page brings it back out first.
  function dock(slot) {
    var is = !!slot; if (is) slot.appendChild(panel); else o.box.appendChild(panel);
    if (is === docked) return;
    docked = is; open = false; view = 'call'; drawn = null; panel.style.cssText = ''; panel.classList.remove('cramped', 'typing');
    if (is) { unread = 0; said(); }
    draw();
  }
  seat(); draw();
  // Only a big screen has room to keep it beside the page. A phone gets the bubble everywhere.
  var wide = window.matchMedia('(min-width: 1000px) and (min-height: 480px)'), inside = null;
  function rehouse() { var slot = null; try { slot = wide.matches && inside && inside.document.getElementById('group-talk'); } catch (e) {} dock(slot || null); }
  wide.addEventListener('change', rehouse);
  return { group: update, page: function (w) {
    inside = w;
    try { keys(w); w.addEventListener('pagehide', function () { if (inside === w) { inside = null; dock(null); } }); } catch (e) {}
    held = false; gate(); rehouse();
  } };
};
