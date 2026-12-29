// Driving, for any game with a truck on a road from road.js: the vehicles, the kinds of ground, and one step of moving. No drawing, page or chance.
//   CONVOY_DRIVE.move(sim, truck, input)    input: { steer: -1 to 1, gas, push, brake }
//   CONVOY_DRIVE.truck(kind, about)         a truck standing still
//   CONVOY_DRIVE.shove(sim, truck)          a push from behind, which frees one that's stuck in a river
// Everything happens on the road: `s` is metres along it, `x` is metres right of its middle.
// Roads with a `haul` pull trucks back on climbs and rush them down descents. It's how strong gravity is, and 0 leaves hills gentle.
window.CONVOY_DRIVE = (function () {
  'use strict';
  var STEP = 1 / 60, G = 9.8, sin = window.CONVOY_ROAD.sin, cos = window.CONVOY_ROAD.cos;
  var WALL = 0.35;        // metres a truck's middle keeps from the edge between canyon walls or shed posts. Scraping along one is slow, but never the end
  var REST = 1 / 11;      // heat lost each second without boost
  var TOW = { near: 4, far: 28, cool: 0.06, speed: 1.07 }; // close behind another truck, out of the wind. A line of trucks is faster than one alone
  var BOIL = 6;           // seconds without boost after overheating. The truck still drives as fast as ever
  // The deep side of a river. drag: how much of its speed a truck loses each second in there, and boost: how much less if it's boosting. least: of its speed, however long.
  // bog: slower than this and it's stuck. stuck: seconds to dig itself out. rock: seconds saved each time the wheel is swung from one side to the other
  var RIVER = { drag: 0.24, boost: 0.4, least: 0.3, bog: 8, stuck: 5, rock: 0.75 };

  // The vehicles. Each is best at one thing and pays for it with another, and `good` and `bad` say so on the start screen.
  // top and boost: metres a second. gas: how hard it pulls. turn: how fast it can swing round. grip: sideways hold.
  // bite: how quickly it goes where it points, so a low one slides more. warm: seconds of boost in a cold engine.
  // soft: how well it takes mud, sand and rough ground. heavy: how hard it is to shove. tough: how much sooner it's back after rolling over.
  var TRUCKS = [
    { id: 'rust', name: 'Jeep', good: 'Quickest round the bends', bad: 'Slowest on the straights', top: 29.4, boost: 35, gas: 12, turn: 1.85, grip: 12.5, bite: 7, warm: 3.8, soft: 0.6, heavy: 1, tough: 1 },
    { id: 'slate', name: 'Wagon', good: 'Fastest on the straights', bad: 'Runs wide in the bends', top: 32.4, boost: 38.5, gas: 10, turn: 1.5, grip: 11.1, bite: 4.6, warm: 4, soft: 0.5, heavy: 1.2, tough: 1 },
    { id: 'ochre', name: 'Pickup', good: 'Shrugs off crashes and rough ground', bad: 'Its boost overheats soonest', top: 31, boost: 37, gas: 10.5, turn: 1.6, grip: 11.9, bite: 5.8, warm: 2.6, soft: 1.1, heavy: 1.2, tough: 1.8 },
    { id: 'mist', name: 'Cruiser', good: 'Boosts for longest', bad: 'Light, so others shove it about', top: 30.3, boost: 36, gas: 10.5, turn: 1.6, grip: 11.6, bite: 5.6, warm: 5.8, soft: 0.65, heavy: 0.6, tough: 1 },
    { id: 'sage', name: 'Van', good: 'Heavy, and barges others aside', bad: 'Slow to pick up speed', top: 31.6, boost: 37.3, gas: 8.45, turn: 1.55, grip: 12, bite: 5.4, warm: 4.4, soft: 0.8, heavy: 3, tough: 1.2 }
  ];
  // speed: how much of a truck's speed is left on it (`soft` trucks keep more). grip: of the truck's own. cool: heat lost a second.
  var GROUNDS = {
    gravel: { speed: 1, grip: 1 }, rock: { speed: 1, grip: 1.05 }, mud: { speed: 0.55, grip: 0.7 }, sand: { speed: 0.86, grip: 0.78 },
    snow: { speed: 0.93, grip: 0.64 }, ice: { speed: 1, grip: 0.42 }, wood: { speed: 1, grip: 0.92 }, water: { speed: 0.6, grip: 0.8, cool: 0.3 }, rough: { speed: 0.5, grip: 0.75 },
    scree: { speed: 0.92, grip: 0.74 }, powder: { speed: 0.66, grip: 0.62 }, deep: { speed: 0.6, grip: 0.62, cool: 0.4 },
    packed: { speed: 1, grip: 0.86 } // snow or sand pressed hard by other trucks
  };

  // How worn the road is, on top of what it's made of. slip: how much grip is lost at 30 metres a second, because the wheels are hardly touching. drag: of its speed.
  // shake: how much it rattles the truck, for whoever draws it. `soft` trucks mind it less
  var FACES = { cracked: { slip: 0.06, drag: 0, shake: 0.35 }, washboard: { slip: 0.24, drag: 0.02, shake: 0.8 }, ruts: { slip: 0.12, drag: 0.05, shake: 0.6 }, stones: { slip: 0.18, drag: 0.05, shake: 1 }, ledges: { slip: 0.04, drag: 0, shake: 0.3 } };
  // The share of its grip a truck keeps at s, going v
  function hold(r, s, v, K) { var f = FACES[r.worn(s)]; return f ? 1 - f.slip * Math.min(1.2, v / 30) * (1.2 - K.soft * 0.45) : 1; }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function truck(kind, about) {
    var t = { kind: kind, s: 0, x: 0, y: 0, vy: 0, v: 0, head: 0, course: 0, steer: 0, slip: 0, heat: 0, boil: 0, air: 0, down: 0, safe: 0, home: 0, push: false, brake: false, tow: false, ground: 'gravel', wade: 0, stuck: 0, kick: 0, loose: false, swung: 0, bump: 0, lost: '', input: { steer: 0, gas: false, push: false, brake: false } };
    Object.keys(about || {}).forEach(function (k) { t[k] = about[k]; }); return t;
  }

  // Deep water: too slow and the wheels dig in. Swinging the wheel from side to side rocks it out.
  function bog(sim, t, input, name, dt) {
    if (t.stuck) {
      var way = input.steer > 0.4 ? 1 : input.steer < -0.4 ? -1 : 0; t.stuck -= dt; if (way && way !== t.swung) { if (t.swung) { t.stuck -= RIVER.rock; sim.tell('rock', { truck: t.i }); } t.swung = way; }
      if (t.stuck <= 0) free(sim, t); return;
    }
    if (name !== 'deep') { t.wade = 0; t.loose = false; return; } if (t.air > 0 || t.loose || sim.time < 0) return;
    t.wade += dt * (t.push ? RIVER.boost : 1); if (t.v < RIVER.bog) { t.stuck = RIVER.stuck; t.swung = 0; t.push = false; sim.tell('stuck', { truck: t.i }); }
  }
  // A small shove of speed from hitting something worth hitting. For a moment the rough doesn't slow it.
  var KICK = { time: 1.5, jolt: 4, top: 1.1 };
  function kick(t) { t.kick = KICK.time; t.v = Math.min(t.v + KICK.jolt, Math.max(t.v, t.kind.boost * KICK.top)); }
  function free(sim, t) { t.stuck = 0; t.wade = 0; t.loose = true; t.v = Math.max(t.v, 7); sim.tell('free', { truck: t.i }); }
  function shove(sim, t) { if (t.stuck) free(sim, t); }

  // One step of driving, along the road and across it. Says no if the truck is rolling over, and there's nothing more to do.
  // sim: { road, time, tell(type, about), roll(truck, why), right(truck), sheltered(truck) }
  function move(sim, t, input) {
    var r = sim.road, K = t.kind, go = sim.time >= 0, dt = STEP;
    t.safe = Math.max(0, t.safe - dt); t.kick = Math.max(0, t.kick - dt); t.bump = Math.max(0, t.bump - dt * 3); 
    if (t.down > 0) { t.down -= dt * K.tough; t.v *= 0.97; t.heat = Math.max(0, t.heat - REST * dt); if (t.down <= 0) sim.right(t); return false; }

    var k = r.get('k', t.s), w = r.get('w', t.s), name = Math.abs(t.x) > w + 0.3 ? 'rough' : r.ground(t.s, t.x), gr = GROUNDS[name] || GROUNDS.gravel, grade = r.get('g', t.s);
    var face = Math.abs(t.x) > w ? null : FACES[r.worn(t.s)]; if (face) gr = { speed: gr.speed * (1 - face.drag * (1.2 - K.soft * 0.45)), grip: gr.grip * hold(r, t.s, t.v, K), cool: gr.cool };
    if (name !== t.ground) { if ((name === 'water' || name === 'deep') && t.ground !== 'water' && t.ground !== 'deep' && !t.air) sim.tell('splash', { truck: t.i }); t.ground = name; }
    var climb = r.haul; bog(sim, t, input, name, dt);
    t.push = !!input.push && go && !t.boil && !t.home; t.gas = !!(input.gas || t.push || t.kick) && go; t.brake = !!input.brake || !go;
    t.steer += clamp((input.steer || 0) - t.steer, -dt * 6, dt * 6);

    // Heat only pays for boost. Overdo it and the boost is gone for a while, but the race isn't.
    var tow = sim.sheltered(t); t.tow = tow;
    if (t.push) t.heat += dt / K.warm; else if (go) t.heat -= dt * (REST + (tow ? TOW.cool : 0));
    if (gr.cool && !t.air) t.heat -= gr.cool * dt;
    if (t.boil) { t.boil = Math.max(0, t.boil - dt); if (!t.boil) { t.heat = Math.min(t.heat, 0.4); sim.tell('cool', { truck: t.i }); } }
    else if (t.heat >= 1) { t.boil = BOIL; t.push = false; sim.tell('boil', { truck: t.i }); }
    if (t.heat > 0.78 && !t.warned && t.push) { t.warned = true; sim.tell('hot', { truck: t.i }); } if (t.heat < 0.6) t.warned = false;
    t.heat = clamp(t.heat, 0, 1);

    var kept = t.kick ? 1 : gr.speed + (1 - gr.speed) * (gr.speed < 0.9 ? K.soft * 0.7 : 0), top = (t.push || t.kick ? K.boost : K.top) * (t.pace || 1) * kept * (tow ? TOW.speed : 1) * (t.kick ? KICK.top : 1);
    if (t.wade) top *= Math.max(RIVER.least, 1 - t.wade * RIVER.drag); if (climb) top *= 1 + clamp(-grade * 0.6, 0, 0.14); // Water drags, and going down a mountain is quick
    var pull = K.gas * (t.push ? 1.5 : 1) * (climb ? Math.min(1, 0.3 + gr.grip * 0.75) : 1); // Wheels spin when it's slippery and steep
    if (t.air <= 0) {
      if (t.brake) t.v -= Math.min(t.v, (go ? 15 : 30) * gr.grip * dt);
      else if (!t.gas) t.v -= Math.min(t.v, (3 + t.v * 0.12) * dt);
      else if (t.v < top) t.v += pull * (1 - (t.v / top) * (t.v / top)) * dt + 0.02 * dt;
      else t.v -= Math.min(t.v - top, (name === 'rough' || name === 'mud' || name === 'water' || name === 'deep' || name === 'powder' ? 22 : 7) * dt);
      if (t.v > 4) t.v -= G * grade * (climb || 0.4) * dt;
    }
    t.v = Math.max(0, t.v); if (t.stuck) t.v = Math.min(t.v, 0.5);

    // The truck points one way and goes another. How well the tires hold decides how soon the two agree.
    var held = K.grip * gr.grip * (t.air > 0 ? 0 : 1), most = Math.min(K.turn, held * (t.brake && t.v > 9 ? 1.75 : 1.3) / Math.max(4, t.v)) * Math.min(1, t.v / 5);
    var slip = t.head - t.course, along = t.v * cos(t.course) / Math.max(0.35, 1 - k * t.x);
    t.head += (t.steer * most - slip * (Math.abs(t.steer) > 0.1 ? 0.6 : 3) * (t.air > 0 ? 0 : 1)) * dt - k * along * dt;
    var side = held / Math.max(3, t.v); t.course += clamp(slip * K.bite, -side, side) * dt - k * along * dt;
    if (t.air <= 0) t.v -= t.v * Math.min(0.9, slip * slip * 1.6) * dt;
    t.slip = slip; t.head = clamp(t.head, -1.5, 1.5); t.course = clamp(t.course, -1.4, 1.4);
    if (go || t.v > 0) { t.s += along * dt; t.x += t.v * sin(t.course) * dt; if (t.air <= 0 && !t.stuck) t.x += r.get('flow', t.s) * dt; }

    if (r.walled(t.s) && Math.abs(t.x) > w - WALL) {
      var way = Math.sign(t.x), into = t.v * sin(t.course) * way; t.x = way * (w - WALL);
      if (into > 1.5) { t.v -= Math.min(t.v * 0.5, into * 2.6); t.bump = clamp(into / 8, 0.3, 1); sim.tell('knock', { truck: t.i }); }
      t.v -= t.v * 0.8 * dt; if (into > 0) { t.course = -way * 0.03; t.head = clamp(t.head * way, -1, 0.02) * way; }
    }

    // Over a crest faster than the ground falls away, and it flies.
    var h = r.get('y', t.s), down = r.get('g', t.s) * along, gap = r.missing(t.s), edge = h; if (gap) h = -1e9;
    if (t.air > 0) {
      t.vy -= G * dt; t.y += t.vy * dt; t.air += dt;
      if (gap ? t.y < edge - 1.7 : h - t.y > 0.9) { t.gap = gap || r.missing(t.s - 6); sim.roll(t, 'gap'); return false; } // Short of the far side
      if (t.y <= h) { var hit = clamp((down - t.vy) / 9, 0, 1); if (t.air > 0.3) { sim.tell('land', { truck: t.i, hard: hit }); t.bump = hit; } t.y = h; t.vy = down; t.air = 0; }
    } else if (h < t.y + (t.vy - G * dt) * dt - 0.004 && (t.v > 12 || gap)) { t.vy -= G * dt; t.y += t.vy * dt; t.air = dt; }
    else { t.vy = down; t.y = h; }
    return true;
  }
  return { STEP: STEP, G: G, TRUCKS: TRUCKS, GROUNDS: GROUNDS, FACES: FACES, hold: hold, WALL: WALL, REST: REST, TOW: TOW, BOIL: BOIL, RIVER: RIVER, truck: truck, move: move, shove: shove, kick: kick, clamp: clamp };
})();
