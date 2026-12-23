// The animated convoy driving up the road at the foot of a page. Load it after <main>.
(function () {
  // The road and the logo's three trucks, added behind the page's words. Convoy also takes its truck art from here.
  document.querySelector('main').insertAdjacentHTML('afterend', `
<svg class="ground" viewBox="0 0 1440 320" preserveAspectRatio="none" aria-hidden="true">
  <path fill="#A9672F" d="M0 236Q800 204 1440 0V320H0Z"/>
  <path fill="#E0A23A" d="M0 262Q800 232 1440 56V320H0Z"/>
  <path fill="#C98529" d="M0 296Q860 280 1440 136V320H0Z"/>
</svg>
<!-- The logo's three trucks, recolored to show up on the cream sky. data-rear and data-front are the wheel centers. -->
<svg class="convoy" aria-hidden="true">
  <defs>
    <g id="wheel">
      <circle r="25" fill="#22333F"/><circle r="21.5" fill="#111B22"/>
      <path stroke="#8FA3AB" stroke-width="3.5" d="M0-18V18M-15.600-9 15.600 9M-15.600 9 15.600-9"/>
      <circle r="10.500" fill="#FBF6EA"/><path stroke="#111B22" stroke-width="3" d="M-7 0H7M0-7V7"/>
    </g>
  </defs>
  <g class="dust"></g>
  <g class="chain" fill="none" stroke="#111B22" stroke-linecap="round" visibility="hidden"></g>
  <g class="truck" data-rear="34" data-front="130" visibility="hidden">
    <g class="body">
      <rect x="-13" y="-74" width="14" height="40" rx="5" fill="#111B22"/>
      <path fill="#A9672F" d="M2-62 5-94Q5-97 9-97H94L103-66 148-62Q153-61 153-55V-42H162V-30H-4V-40H2Z"/>
      <path fill="#FBF6EA" d="M13-90H58V-68H11ZM66-90H89L96-68H66Z"/>
      <path stroke="#22333F" stroke-width="2.500" fill="none" d="M62-94V-34M99-64V-34M4-63H60"/>
    </g>
  </g>
  <g class="truck" data-rear="42" data-front="180" visibility="hidden">
    <g class="body">
      <path fill="#3C5361" d="M0-62 5-92H86V-95H146L156-66 204-62Q209-61 209-55V-42H216V-30H-5V-40H0Z"/>
      <path fill="#FBF6EA" d="M14-86H44V-69H11ZM49-86H79V-69H49ZM93-88H114V-67H93ZM119-88H141L148-67H119Z"/>
      <path stroke="#22333F" stroke-width="2.500" fill="none" d="M86-92V-34M2-63H84M116.500-66V-34M150-64V-34"/>
    </g>
  </g>
  <g class="truck" data-rear="42" data-front="160" visibility="hidden">
    <g class="body">
      <path fill="#22333F" d="M0-62H84L87-88Q88-92 92-92H124Q128-92 130-89L148-63 188-58Q196-56 197-48V-30H201V-22H-4V-31H0Z"/>
      <path fill="#FBF6EA" d="M93-86H105V-64H91ZM109-86H123L138-64H109Z"/>
      <path stroke="#8FA3AB" stroke-width="2.500" fill="none" d="M85-61V-27M0-44H84"/>
      <path fill="#E0A23A" d="M4-100Q4-104 8-104H76Q80-104 80-100V-86H4Z"/>
      <path stroke="#3C5361" stroke-width="5" d="M2-84H82M12-84V-60M72-84V-60"/>
      <path fill="#3C5361" d="M24-79H62V-69H24Z"/>
    </g>
  </g>
</svg>`);

  var NS = 'http://www.w3.org/2000/svg';
  var svg = document.querySelector('.convoy');
  var ground = document.querySelector('.ground');
  var dust = svg.querySelector('.dust');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var W, H, G, scale, speed, loop;

  var trucks = [].map.call(svg.querySelectorAll('.truck'), function (el, i) {
    var t = { el: el, body: el.querySelector('.body'), rear: +el.dataset.rear, front: +el.dataset.front, slot: i * 255, wheels: [], next: 0 };
    [t.rear, t.front].forEach(function (x) {
      var w = document.createElementNS(NS, 'use');
      w.setAttribute('href', '#wheel');
      el.appendChild(w);
      t.wheels.push({ el: w, x: x });
    });
    return t;
  });

  var puffs = [];
  for (var i = 0; i < 36; i++) {
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('fill', i % 2 ? '#C98529' : '#8FA3AB');
    c.setAttribute('opacity', 0);
    dust.appendChild(c);
    puffs.push({ el: c, age: 9 });
  }
  var nextPuff = 0;

  // On about half of the passes, the second truck tows the last one on a chain.
  var TOW_CHANCE = 0.5;
  var chain = svg.querySelector('.chain');
  var links = [], pass = -1, towing = false;
  for (var n = 0; n < 8; n++) {
    var link = document.createElementNS(NS, 'rect');
    var flat = n % 2;
    link.setAttribute('x', -8); link.setAttribute('width', 16);
    link.setAttribute('y', flat ? -0.5 : -4.5); link.setAttribute('height', flat ? 1 : 9);
    link.setAttribute('rx', flat ? 0.5 : 4.5); link.setAttribute('stroke-width', 3);
    chain.appendChild(link);
    links.push(link);
  }

  function measure() {
    W = svg.clientWidth; H = svg.clientHeight; G = ground.getBoundingClientRect().height;
    scale = Math.max(0.32, Math.min(0.62, W / 2700));
    speed = Math.max(48, Math.min(120, W / 13));
    loop = W + 1000 * scale;
  }

  // Height of the road's top edge at x: the first .ground path, solved for x.
  function roadY(x) {
    var t = 5 - Math.sqrt(Math.max(0, 25 - x / W * 9));
    return H - G + G / 320 * (236 * (1 - t) * (1 - t) + 408 * t * (1 - t));
  }

  // Where a point on a truck lands on screen when its rear wheel is at x.
  function pointOn(t, x, px, py) {
    var base = (t.front - t.rear) * scale;
    var y = roadY(x);
    var a = Math.atan2(roadY(x + base) - y, base);
    var dx = (px - t.rear) * scale, dy = py * scale;
    return { x: x + dx * Math.cos(a) - dy * Math.sin(a), y: y + 2 + dx * Math.sin(a) + dy * Math.cos(a) };
  }

  // Decide once per pass, while the last two trucks are both off screen.
  function rollTow(dist) {
    var p = Math.floor((dist + 750 * scale) / loop);
    if (p === pass) return;
    pass = p;
    towing = Math.random() < TOW_CHANCE;
    trucks[2].slot = towing ? 540 : 510;
    chain.setAttribute('visibility', towing ? 'visible' : 'hidden');
  }

  function drawChain(dist) {
    if (!towing) return;
    var lead = trucks[1], last = trucks[2];
    var a = pointOn(last, last.x, 198, -27);
    var b = pointOn(lead, last.x + (last.slot - lead.slot) * scale, -2, -35);
    var sag = (22 + Math.sin(dist / scale / 23) * 5) * scale;
    links.forEach(function (el, i) {
      var k = (i + 0.5) / links.length;
      var x = a.x + (b.x - a.x) * k;
      var y = a.y + (b.y - a.y) * k + sag * 2 * k * (1 - k);
      var turn = Math.atan2(b.y - a.y + sag * 2 * (1 - 2 * k), b.x - a.x) * 180 / Math.PI;
      el.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + turn + ') scale(' + scale + ')');
    });
  }

  function draw(dist, dt) {
    rollTow(dist);
    trucks.forEach(function (t) {
      // x is the rear wheel. The leader starts far enough in that all three show at once.
      var x = (dist + (560 - t.slot) * scale) % loop;
      if (x > W + 60 * scale) x -= loop;
      t.x = x;
      var base = (t.front - t.rear) * scale;
      var y = roadY(x);
      var a = Math.atan2(roadY(x + base) - y, base);
      t.el.setAttribute('transform', 'translate(' + x + ' ' + (y + 2) + ') rotate(' + a * 180 / Math.PI + ') scale(' + scale + ') translate(' + -t.rear + ' 0)');
      t.el.setAttribute('visibility', 'visible');
      var spin = dist / (25 * scale) * 180 / Math.PI % 360;
      t.wheels.forEach(function (w) {
        w.el.setAttribute('transform', 'translate(' + w.x + ' -25) rotate(' + spin + ')');
      });
      var d = dist / scale + t.slot;
      t.body.setAttribute('transform', 'translate(0 ' + (Math.sin(d / 31) * 1.6 + Math.sin(d / 13) * 0.9) + ') rotate(' + Math.sin(d / 47) * 0.9 + ' 90 -40)');

      t.next -= dt;
      if (dt && t.next <= 0) {
        t.next = 0.13 + Math.random() * 0.1;
        var p = puffs[nextPuff++ % puffs.length];
        p.age = 0; p.x = x - 22 * scale; p.y = y - 4 * scale;
        p.r = (7 + Math.random() * 7) * scale; p.up = (20 + Math.random() * 30) * scale;
      }
    });
    drawChain(dist);
    puffs.forEach(function (p) {
      if (p.age > 1.5) return;
      p.age += dt;
      var k = Math.min(1, p.age / 1.5);
      p.el.setAttribute('cx', p.x - 30 * scale * k);
      p.el.setAttribute('cy', p.y - p.up * k);
      p.el.setAttribute('r', p.r * (1 + 1.8 * k));
      p.el.setAttribute('opacity', 0.5 * (1 - k));
    });
  }

  var dist = 0, last = 0, frame = 0;
  function tick(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (document.body.classList.contains('playing')) dt = 0; // The game is covering the page.
    dist += speed * dt;
    draw(dist, dt);
    frame = requestAnimationFrame(tick);
  }
  function start() {
    cancelAnimationFrame(frame);
    measure();
    last = 0;
    if (still.matches) {
      puffs.forEach(function (p) { p.age = 9; p.el.setAttribute('opacity', 0); });
      draw(0, 0);
    } else frame = requestAnimationFrame(tick);
  }
  window.addEventListener('resize', start);
  window.addEventListener('load', start);
  if (still.addEventListener) still.addEventListener('change', start);
  start();
})();
