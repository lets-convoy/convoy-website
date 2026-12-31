// Screens, taps, sound and the frame loop.
import { createView } from './draw.js';

const { Sim, TUNE } = window.PASS;
const $ = id => document.getElementById(id);
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
const tap = touch ? 'Tap' : 'Click';

let sim = new Sim(), state = 'menu', two = false, muted = false, last = 0, acc = 0, view, audio = null, noteT = 0, frames = 0, fpsAt = 0;

function load() { try { return +localStorage.getItem('pop-up-pass-best') || 0; } catch (e) { return 0; } }
let best = load();
function keep(n) { best = n; try { localStorage.setItem('pop-up-pass-best', n); } catch (e) {} }

// Paper sounds made in code: a burst of filtered noise, short for a fold, low for a fall.
function rustle(freq, dur, vol, at = 0) {
  if (!audio || muted) return;
  const n = Math.ceil(audio.sampleRate * dur), buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.5) * Math.min(1, i / (n * 0.04));
  const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8; g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(audio.destination); src.start(audio.currentTime + at);
}
function wake() { try { audio = audio || new AudioContext(); audio.resume(); } catch (e) {} }

function say(text, secs = 2.5) { $('note').textContent = text; noteT = secs; }

const spots = sim.spots.map((s, i) => {
  const b = document.createElement('button');
  b.className = 'spot'; b.setAttribute('aria-label', 'Fold up peak ' + (i + 1));
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 19 10 5l4 7 2-3 6 10z"/></svg>';
  b.addEventListener('pointerdown', e => { e.preventDefault(); fold(i); });
  b.addEventListener('click', e => { if (e.detail === 0) fold(i); });
  $('spots').appendChild(b);
  return b;
});
function fold(i) {
  if (state !== 'playing') return;
  wake();
  if (sim.fold(i)) return;
  if (sim.why(i) === 'shut') { say('Leave them one way through.'); spots[i].classList.remove('no'); void spots[i].offsetWidth; spots[i].classList.add('no'); }
}

function start() {
  wake();
  sim = new Sim(); state = 'playing'; acc = 0;
  $('menu').hidden = $('end').hidden = $('paused').hidden = true;
  $('brake').hidden = !two;
  say(two ? 'Driver: hold Brake at the bottom. Mountain: ' + tap.toLowerCase() + ' a peak.' : tap + ' a crease to stand a peak up. Two at a time.', 5);
  place();
}
function pause(on) {
  if (on && state !== 'playing') return;
  if (!on && state !== 'paused') return;
  state = on ? 'paused' : 'playing'; $('paused').hidden = !on; acc = 0; sim.brake = false;
}
function finish() {
  state = 'over';
  const home = sim.trucks.filter(t => t.state === 'home').length, won = sim.over === 'mountain';
  if (sim.flips > best) keep(sim.flips);
  $('end-title').textContent = won ? 'Night falls. The mountain holds.' : 'All three made the summit.';
  $('end-text').textContent = (won ? home + ' of 3 got up. ' : 'With ' + Math.ceil(TUNE.dusk - sim.time) + ' seconds of light to spare. ') + 'Trucks tipped off the page: ' + sim.flips + ' (best ' + best + ').';
  setTimeout(() => { if (state === 'over') $('end').hidden = false; }, 700);
}

function place() {
  const w = innerWidth, h = innerHeight;
  view.resize(w, h, $('top').offsetHeight + 8, $('bottom').offsetHeight + 8);
  sim.spots.forEach((s, i) => { const [x, y] = view.screen(s.x + Math.sin(view.yaw[i]) * 1.1, 0.1, s.z + Math.cos(view.yaw[i]) * 1.1); spots[i].style.left = x + 'px'; spots[i].style.top = y + 'px'; });
}

function hud() {
  $('clock').textContent = Math.max(0, Math.ceil(TUNE.dusk - sim.time)) + 's';
  $('home').textContent = sim.trucks.filter(t => t.state === 'home').length + '/3';
  $('flips').textContent = sim.flips;
  sim.spots.forEach((s, i) => { spots[i].classList.toggle('up', s.up); spots[i].classList.toggle('cool', !s.up && s.cool > 0); });
  if (two) $('fuel').style.width = sim.fuel / TUNE.brake * 100 + '%';
}

function events() {
  sim.events.forEach(e => {
    if (e.type === 'rise') rustle(1500, 0.22, 0.5);
    else if (e.type === 'stood') rustle(500, 0.12, 0.7);
    else if (e.type === 'fall') rustle(900, 0.3, 0.3);
    else if (e.type === 'flip') { rustle(260, 0.35, 0.9); rustle(2400, 0.4, 0.4, 0.12); say(['Over it goes!', 'Off the page!', 'That one is walking.'][sim.flips % 3]); if (navigator.vibrate) navigator.vibrate(40); }
    else if (e.type === 'home') { rustle(1800, 0.5, 0.35); say('A truck is at the summit.'); }
    else if (e.type === 'over') finish();
  });
  sim.events.length = 0;
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (state === 'playing') {
    acc += dt;
    while (acc >= 1 / 60) { sim.step(1 / 60); acc -= 1 / 60; events(); if (state !== 'playing') break; }
    if (noteT > 0 && (noteT -= dt) <= 0) $('note').textContent = '';
    hud();
  }
  view.frame(sim, state === 'paused' ? 0 : dt);
  frames++;
  if (now - fpsAt > 1000) { $('fps').textContent = Math.round(frames * 1000 / (now - fpsAt)) + ' fps'; frames = 0; fpsAt = now; }
}

view = createView($('view'));
$('go-solo').addEventListener('click', () => { two = false; start(); });
$('go-two').addEventListener('click', () => { two = true; start(); });
$('again').addEventListener('click', start);
$('to-menu').addEventListener('click', () => { sim = new Sim(); state = 'menu'; $('end').hidden = true; $('menu').hidden = false; $('brake').hidden = true; });
$('resume').addEventListener('click', () => pause(false));
$('pause').addEventListener('click', () => pause(state === 'playing'));
$('mute').addEventListener('click', () => { muted = !muted; $('mute').setAttribute('aria-pressed', muted); $('mute').textContent = muted ? 'Sound off' : 'Sound on'; });
let lensOn = true;
$('lens').addEventListener('click', () => { lensOn = !lensOn; view.setLens(lensOn); $('lens').textContent = lensOn ? 'Lens on' : 'Lens off'; place(); });
const brake = on => e => { e.preventDefault(); if (state === 'playing') sim.brake = on; $('brake').classList.toggle('held', on); };
$('brake').addEventListener('pointerdown', brake(true));
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => $('brake').addEventListener(t, brake(false)));
document.querySelectorAll('button').forEach(b => b.addEventListener('mousedown', e => e.preventDefault()));
addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'Space') { if (state === 'menu') { e.preventDefault(); two = false; start(); } else if (state === 'playing' && two) { e.preventDefault(); sim.brake = true; } }
  else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') pause(state === 'playing');
  else if (e.key === 'm' || e.key === 'M') $('mute').click();
  else if (e.key >= '1' && e.key <= '7') fold(+e.key - 1);
});
addEventListener('keyup', e => { if (e.code === 'Space') sim.brake = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
addEventListener('resize', () => { if (getComputedStyle($('turn')).display !== 'none') pause(true); place(); });
addEventListener('contextmenu', e => e.preventDefault());
place();
if (document.fonts) document.fonts.ready.then(place);
requestAnimationFrame(loop);
window.POPUP_GAME = { get sim() { return sim; }, get state() { return state; }, fold, start, view };
