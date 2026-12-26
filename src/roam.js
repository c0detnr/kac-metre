// Serbest harita: oyuncu her yöne yürür, Space ile sipere yaslanır, çatışma çevresinde sürer.
// Eski şeritli oyun game.js'te kalır; kurallar rules.js'ten ortaktır.
import * as THREE from 'three';
import { createRender } from './render.js';
import { createBridge } from './bridge.js';
import { createLandscape } from './landscape.js';
import { addFlames, addSmoke } from './ruins.js';
import { cell, HALF } from './geography.js';
import { createProps } from './props.js';
import { createCovers } from './covers.js';
import { createFx } from './fx.js';
import { SEAT, createSoldier } from './soldier.js';
import { loadAppearance, saveAppearance, appearance } from './appearance.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createChart } from './chart.js';
import { createControls, bindInput } from './input.js';
import { createAtmosphere } from './atmosphere.js';
import { createFront } from './front.js';
import { createThreats } from './threats.js';
import { createSpace } from './body.js';
import { createNav } from './nav.js';
import { createSquad } from './squad.js';
import { createTempo, spawnPoint } from './tempo.js';
import { FPV, createFlight } from './drone.js';
import { TANK, createTank, dressTank } from './tank.js';
import { createDrop, footprint, forecast } from './drop.js';
import {
  ALLY, BLASTS, BLIND, CHECK, DOWN, ENEMY, FREE, OPENING, OPTICS, PLAYER, PROP_HP, SIGHTED, SOLDIERS, SWAP, THROW, WEAPONS,
  blastHits, clamp, createBag, createLoadout, lerp, parseForce, passDistance, range, recoilImpulse, trace,
} from './rules.js';

const RADIUS = 0.35; // askerin yürürken kapladığı daire
const ROCKET_SPEED = 55, SHELL_SPEED = 260, SHOT = 110;
const SWARM = 3; // aynı anda havadaki düşman dronu; oyuncununkiyle ses modülünün dörtlük sınırına sığar
const SIGHT = { fog: 26, other: 45 };
const SEEN = 46; // sisin yuttuğu uzaklık: ötesindeki siper ve ceset çizilmez
const TORCH = { x: 0.2, y: 1.38, z: 0.45 }; // göğüsteki fenerin yeri: sağ, yukarı, ileri (m)
const CALL = { first: 150, again: 480, rings: 7, gap: 3.2 }; // ölünün telefonu (sn)
const TANKS = 3, TANK_NEAR = [8, 22], TANK_AGAIN = [18, 45], TANK_LOST = 75, TANK_WRECK = 30; // ilk tankın, ötekilerin yerleşme uzaklığı; bundan geride kalan sağlam ve yanık tank yakına taşınır (m)
const ARMOR = new Set(['shell', 'bomb']); // tanka işleyen patlamalar
const PROP_BOX = { barrel: [0.3, 0.9, 0.3], crate: [0.5, 0.84, 0.3], vehicle: [3.1, 1.9, 1.1] };
const { damp, smoothstep } = THREE.MathUtils;
const eye = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3(), spot = new THREE.Vector3(), chest = new THREE.Vector3();
const from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3(), at = new THREE.Vector3(), end = new THREE.Vector3();
const rnd = Math.random;

/** Yerdeki telefonun ekranı. */
function createScreen() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 128; c.height = 256;
  g.fillStyle = '#0d1420'; g.fillRect(0, 0, 128, 256);
  g.textAlign = 'center'; g.fillStyle = '#eef4ff'; g.font = '600 32px sans-serif'; g.fillText('Mom', 64, 84);
  g.fillStyle = '#8fa3bd'; g.font = '15px sans-serif'; g.fillText('calling…', 64, 112);
  for (const [x, color] of [[36, '#c8443c'], [92, '#3f9d58']]) { g.fillStyle = color; g.beginPath(); g.arc(x, 204, 17, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map }));
  mesh.visible = false;
  return mesh;
}

export function createRoam(canvas, hudRoot) {
  const render = createRender(canvas, { torch: true }), { scene } = render;
  const force = parseForce(location.search, []);
  const practice = { invincible: false, ammo: false, freeze: false, recoil: 1, dynamic: true };
  const nextMan = createBag(SOLDIERS);
  const query = new URLSearchParams(location.search);
  const nextSeed = () => query.has('seed') ? Number(query.get('seed')) >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0];
  const map = query.get('map') === 'bridge' ? createBridge(scene) : createLandscape(scene,nextSeed()), { groundY } = map;
  const audio = createAudio({regions:!!map.world}), controls = createControls({ free: true }), hud = createHud(hudRoot, (name, down) => controls.pad(name, down));
  const chart = createChart(hudRoot, map);
  render.onAim = hud.moveAim;

  const me = { x: 0, y: 0, z: 0, yaw: 0, state: 'walk', suppress: 0, dead: false, lit: false, dark: false, hitTest: (a, b) => (riding ? tank : soldier).hitTest(a, b) };

  // Ses modülü +x'i sağ kulak sayar: dünya farkı bakışa göre döndürülür.
  const right = (dx, dz) => dx * Math.cos(me.yaw) + dz * Math.sin(me.yaw), ahead = (dx, dz) => dx * Math.sin(me.yaw) - dz * Math.cos(me.yaw);
  /** Oyuncuya göre dünya farkı alan ses: atmosfer böyle çağırır; threats me.yaw'ı kendi okur. */
  const near = {
    ...audio,
    shot: (who, x, z = 0, gun) => audio.shot(who, right(x, z), ahead(x, z), gun),
    impact: (material, x, z = 0) => audio.impact(material, right(x, z), ahead(x, z)),
    explosion: (x, size, z = 0) => audio.explosion(right(x, z), size, ahead(x, z)),
    flare: (x, z = 0) => audio.flare(right(x, z), ahead(x, z)),
    stone: (x, z = 0) => audio.stone(right(x, z), ahead(x, z)),
    drone() { const d = audio.drone(); return { ...d, set: (x, dist, throttle, z = 0) => d.set(right(x, z), dist, throttle) }; },
  };
  const world = (name) => (x, z) => audio[name](right(x - me.x, z - me.z), ahead(x - me.x, z - me.z));
  const sound = {
    shot(who, x, z, gun) { near.shot(who, x - me.x, z - me.z, gun); if (Math.hypot(x - me.x, z - me.z) < 38) quiet = 0; },
    impact: (material, x, z) => near.impact(material, x - me.x, z - me.z),
    scream: world('scream'), groan: world('groan'), bodyfall: world('bodyfall'), headshot: world('headshot'), collapse: world('collapse'), treeFall: world('treeFall'), phone: world('phone'),
  };

  const fx = createFx(scene, { groundY, onStone(pos) { if (Math.hypot(pos.x - me.x, pos.z - me.z) < 14 && rnd() < .38) near.stone(pos.x - me.x, pos.z - me.z); } });
  const props = createProps(scene, { groundY });
  const covers = createCovers(scene, {
    onChunk(pos, material, count) { fx.chunk(pos, material, count); if (count > 14) sound.collapse(pos.x, pos.z); },
    onTopple: topple,
  });
  const space = createSpace({ solids: map.solids, bounds: map.bounds });
  const spots = map.covers.map((c) => ({ ...c, cover: null, solid: null }));

  const taught = new Set(), rockets = [], fuses = [], fires = [], fallen = [];
  const arrivals = []; // asker kurmak ~7 ms: karede en çok biri doğar
  const env = { covers, targets: [], props, groundY }, step = { x: 0, z: 0, sprint: false };
  let phase = 'loading', paused = false, time = 0, clock = 0, quiet = 99, lesson = null, tended = 0, ghost = null, inside = false, lull = 0, fpv = null, dropping = false, roar = null, called = false, rush = null, warned = false, tilt = 0, tiltTo = 0; // tilt: bakışın kendiliğinden döndüğü süre // fpv: { stage: 'prep' | 'air' | 'static' | 'back', timer, flight, sound } · ghost: 0 tuşuyla serbest kamera
  let soldier, mood, p, gear, tempo, uniform = loadAppearance();
  let riding = false, motor = null, search = 0; // riding: oyuncu tankın içinde

  furnish();
  const nav = createNav({ space, bounds: map.bounds, groundY, loaded: map.loaded });
  map.bind?.({ enter: enterChunk, leave: leaveChunk });
  const threats = createThreats({ scene, groundY, fx, audio, render, onBlast: blast, onSpot: spotted, space, max: SWARM });
  const tanks = Array.from({ length: TANKS }, () => createTank({ space, groundY, bounds: map.bounds, loaded: map.loaded, crush: flatten, onBump(v) { render.shake(Math.min(0.5, v * 0.06)); near.impact('metal', 0, 0); } }));
  const armors = tanks.map(dressTank);
  let tank = tanks[0]; // binilen, yürürken en yakındaki sağlam tank
  for (const t of tanks) { t.group.visible = false; scene.add(t.group); }
  const squad = createSquad({ scene, space, nav, covers, fx, sound, render, createSoldier, groundY, spots, onShot: squadShot, toss: enemyGrenade });
  const atmosphere = createAtmosphere({ scene, map: { coverSpots: [], ...map }, me, audio: near, fx, render, space });
  // Uçaktan atlayış. ?drop=0 yerde başlatır.
  const drop = createDrop({
    scene, groundY, fx,
    fits: (x, z) => nav.free(x, z) && groundY(x, z) > -0.2 && !map.indoor(x, z), // su, duvar ve çatı olmaz
    clear: (a, b) => !space.raycast(from.set(a.x, a.y - 1, a.z), to.set(b.x, groundY(b.x, b.z) + 1, b.z)),
    step: (pos, dx, dz) => space.move(pos, dx, dz, RADIUS, groundY(pos.x, pos.z)),
    hooks: {
      onLid() { audio.goggles(); },
      onJump() { tilt = 1.8; tiltTo = -0.98; audio.swap(); render.shake(0.35); hud.hint('WASD: glide. Shift: dive. Space: open the parachute.', 5); },
      onDeploy() { tilt = 1.8; tiltTo = -0.34; audio.chute(false); hud.hint('Mouse, A, D: turn. W, S: farther, closer. Shift: descend faster.', 5); },
      onOpen(g) { audio.chute(true); render.shake(Math.min(0.75, 0.25 + g * 0.1)); audio.breath(1); },
      onHit(pos) { fx.explosion(pos, 2.6); for (let i = 0; i < 4; i++) fx.smoke(pos, 3); render.flash(pos, 0xff7a2c, 1100, 0.9); near.explosion(pos.x - me.x, 1, pos.z - me.z); render.shake(0.4); },
      onCrash(pos) { blast(pos, 'vehicle'); roar?.stop(); roar = null; },
      onFlak(pos) {
        const d = Math.hypot(pos.x - me.x, pos.y - me.y, pos.z - me.z);
        fx.explosion(pos, 0.8); for (let i = 0; i < 5; i++) fx.smoke(at.set(pos.x + (rnd() - 0.5) * 2.4, pos.y + (rnd() - 0.5) * 2.4, pos.z + (rnd() - 0.5) * 2.4), 1.5);
        render.flash(pos, 0xffa050, 420, 0.25); near.explosion(pos.x - me.x, 0.45, pos.z - me.z); render.shake(clamp(9 / d, 0.1, 0.5));
      },
      onTracer(a, b, close) { fx.tracer(a, b, true); near.shot('enemy', a.x - me.x, a.z - me.z); if (close && rnd() < 0.5) audio.flyby(rnd() < 0.5 ? -0.6 : 0.6); },
      onTouch(soft, speed) {
        audio.bodyfall(0, 0); audio.step(); render.shake(soft ? 0.3 : clamp(speed * 0.09, 0.45, 0.8)); if (!soft) render.soil(0, 0.5 * render.climate.wet, 0.35);
        for (let i = 0; i < (soft ? 3 : 7); i++) fx.dust(at.set(me.x + (rnd() - 0.5) * 2 - 1, groundY(me.x, me.z) + 0.25, me.z + (rnd() - 0.5) * 2));
      },
      onStep() { audio.bodyfall(0, 0); },
    },
  });
  let flyable = false;
  // Hava ve uzak ateş eski oyundaki zamanlayıcıdan gelir; yan mevzi olayı şeritli oyuna özgü.
  const front = createFront({
    me, allies: { list: [] }, audio: { ...near, flare() {} }, render: { flare: (x) => flare(x - me.x) }, change: weather, // sesi flare() verir
    threats: { shells: threats.shells, shell: (x, who, witness, z) => threats.shell(x, me, null, me.z + (rnd() < .5 ? -1 : 1) * Math.abs(z)) },
  });
  render.onDistant = (dx, size) => { if (phase === 'play') audio.explosion(dx, size, -130); };
  render.onThunder = () => { if (phase === 'play') audio.thunder(); };
  render.setObstacle((a, b) => { const hit = space.raycast(a, b, { covers: true }); return hit ? hit.t : 1; });
  map.corpseSpots.forEach(lay);

  // ---- Ölünün telefonu ----
  const screen = createScreen(), call = { x: 0, y: 0, z: 0, left: 0, timer: 0, on: false, wait: CALL.first };
  scene.add(screen);
  /** Yakındaki bir ölünün yanında telefon çalar; açan olmaz. */
  function dial() {
    let best = null, gap = 14;
    for (const c of [...fallen, ...squad.dead]) { const d = Math.hypot(c.x - me.x, c.z - me.z); if (d > 2 && d < gap) { gap = d; best = c; } }
    if (!best) return false;
    const a = Math.atan2(me.x - best.x, me.z - best.z) + rnd() - 0.5, x = best.x + Math.sin(a) * 0.6, z = best.z + Math.cos(a) * 0.6; // oyuncunun geldiği yanda
    Object.assign(call, { x, y: groundY(x, z), z, left: CALL.rings, timer: 0, on: true, wait: CALL.again });
    screen.position.set(x, call.y + 0.09, z); screen.rotation.set(0.5, a, 0, 'YXZ'); // cebe yaslı, okuyana eğik
    screen.visible = true;
    return true;
  }
  function updateCall(dt) {
    if (!call.on) {
      if (quiet > 8 && (call.wait -= dt) <= 0 && !dial()) call.wait = 5;
      return;
    }
    if ((call.timer -= dt) > 0) return;
    if (call.left-- > 0) { call.timer = CALL.gap; sound.phone(call.x, call.z); render.flash(at.set(call.x, call.y + 0.35, call.z), 0x9fc4ff, 5, CALL.gap); }
    else if (call.left === -1) call.timer = 5; // cevapsız arama bir süre ekranda kalır
    else hangUp();
  }
  function hangUp() { call.on = false; screen.visible = false; }

  /** Fişek baktığı yönde, 13 m önde açılır; side: sağa kayma. */
  function flare(side) {
    render.flare(me.x + 13 * Math.sin(me.yaw) + side * Math.cos(me.yaw), me.z - 13 * Math.cos(me.yaw) + side * Math.sin(me.yaw));
    audio.flare(side, 13);
  }

  // ---- Dünya ----
  /** Yıkılabilir siperler ve prop'lar: hem çizim hem yürüme engeli. */
  function furnish(places = spots, objects = map.props) {
    for (const s of places) {
      if (s.solid) space.remove(s.solid);
      const y = groundY(s.x, s.z) - 0.04, trunk = s.material === 'trunk';
      s.cover = covers.add({ ...s, y, rot: s.rot ?? 0, both: true });
      s.solid = { x: s.x, z: s.z, hw: s.w / 2, hd: trunk ? s.w / 2 : (s.cover.grid.depth ?? 0.36) / 2, rot: s.rot ?? 0, y0: y, y1: y + s.h, material: s.material, cover: s.cover, thin: trunk };
      space.add(s.solid);
    }
    for (const c of objects) {
      const prop = c.instance = props.add(c), [hw, h, hd] = PROP_BOX[c.type];
      prop.solid = { x: c.x, z: c.z, hw, hd, rot: c.rot ?? 0, y0: prop.y, y1: prop.y + h, material: c.type === 'crate' ? 'wood' : 'metal', cover: c.type === 'vehicle' ? undefined : prop };
      space.add(prop.solid);
    }
  }
  function enterChunk(t) {
    t.solids.forEach(space.add);
    t.covers.forEach((s,i) => {
      let n = 0;
      s.seed = map.world.hash(t.i,t.j,200+i)*5000;
      s.random = () => map.world.hash(t.i,t.j,1000+i*10000+n++);
    });
    furnish(t.covers,t.props);
    spots.push(...t.covers);
    for (const {i,grid} of t.state.damage ?? []) {
      const s = t.covers[i];
      Object.assign(s.cover.grid,grid); s.cover.dirty = true;
      if (covers.integrity(s.cover)<.12) { space.remove(s.solid); s.solid = null; }
    }
    for (const {i,hp,dead} of t.state.props ?? []) {
      const obj = t.props[i].instance;
      obj.hp = hp;
      if (dead) { props.explode(obj); space.remove(obj.solid); }
    }
    nav.refresh(t.x,t.z,HALF+1);
  }
  function leaveChunk(t) {
    t.solids.forEach(space.remove);
    const damage = [], objects = [];
    t.covers.forEach((s,i) => {
      const { hp, hp0, src, cols, count, total } = s.cover.grid;
      if (count<total || hp.some((v,k)=>v!==hp0[k])) damage.push({i,grid:{hp,hp0,src,cols,count}});
      if (s.solid) space.remove(s.solid);
      covers.remove(s.cover); spots.splice(spots.indexOf(s),1);
    });
    t.props.forEach(({instance:o},i) => {
      if (o.dead || o.lit || o.hp != null) objects.push({i,hp:o.hp,dead:o.dead || o.lit});
      const fuse = fuses.findIndex(f=>f.prop===o);
      if (fuse>=0) fuses.splice(fuse,1);
      space.remove(o.solid); props.take(o);
    });
    t.state.damage = damage; t.state.props = objects;
    nav.refresh(t.x,t.z,HALF+1);
  }
  function unblock(solid) {
    space.remove(solid); nav.refresh(solid.x, solid.z, Math.max(solid.hw, solid.hd) + 1);
    if (p?.hold?.solid === solid) release();
  }
  function lay(c, i) {
    const cos = Math.cos(c.rot), sin = Math.sin(c.rot);
    const s = createSoldier({ side: i % 3 ? 'enemy' : 'player', seed: 40 + i, groundY: (x) => groundY(c.x + (x - c.x) * cos, c.z - (x - c.x) * sin) });
    s.group.position.set(c.x, groundY(c.x, c.z), c.z);
    s.die();
    if (i % 4 === 1) s.sever(i % 8 === 1 ? 'legR' : 'armL');
    for (let k = 0; k < 260; k++) s.update(1 / 60);
    s.group.rotation.y = c.rot;
    s.group.traverse((o) => { o.castShadow = false; });
    s.group.visible = false;
    scene.add(s.group);
    fallen.push({ s, x: c.x, z: c.z });
  }
  function weather(time, weather, duration = 0) {
    mood = { time, weather };
    render.setMood(mood, duration); audio.setWeather(weather, duration);
    squad.setSight(weather === 'fog' ? SIGHT.fog : SIGHT.other);
  }

  /** Oyunun başı: dünya, birlikler ve tempo sıfırdan. */
  function reset() {
    if (soldier && map.restart) {
      soldier.dispose();
      ghost = null; chart.marks.clear(); map.restart(nextSeed());
    }
    front.reset(); atmosphere.clear(); render.clearEffects(); map.clearCraters();
    threats.clear(); squad.clear(); fx.clear(); hud.clear(); controls.reset(); audio.stopAll();
    rockets.length = fuses.length = fires.length = arrivals.length = 0;
    ground(); hangUp(); call.wait = CALL.first; lull = 0;
    riding = false; motor = null; for (const t of tanks) { t.placed = t.group.visible = false; t.park(false); } // motoru stopAll susturdu
    drop.stop(); roar?.stop(); rush?.stop(); roar = rush = null; dropping = false; chart.wide(false); render.setThin(0);
    weather(force.time ?? OPENING.time, force.weather ?? OPENING.weather);
    tempo = createTempo({ rnd });
    enlist(map.start.x, map.start.z, map.start.yaw);
    if (!flyable) column();
    for (let i = 0; i < 3; i++) reinforce('ally');
    for (let i = 0; i < 4; i++) reinforce('enemy');
    render.update(5, time); // kamera yerine sıçrar; ekran o sırada siyah
  }

  // ---- Tank ----
  /** Yolun üstünde, yol yoksa açık arazide, düz ve yürünerek varılan bir yer; bulunmazsa eski yerinde kalır. */
  function deploy(tank, range, hidden, from = me) {
    const road = (x, z) => { const t = map.chunks?.get(`${cell(x)},${cell(z)}`); return t ? t.surface(x, z).road : -9; };
    const { x: wasX, z: wasZ, placed } = tank, moved = () => tank.placed && (!placed || tank.x !== wasX || tank.z !== wasZ);
    for (const paved of [true, false]) if (!moved()) tank.settle(from, range, (x, z, yaw) => {
      const s = Math.sin(yaw) * 7, c = Math.cos(yaw) * 7, post = { x, z };
      return (!paved || (road(x, z) < -1 && road(x + s, z - c) < 0 && road(x - s, z + c) < 0)) && !map.indoor(x, z) && !(hidden && seen(post)) && !!nav.path(from, post, []);
    });
    tank.group.visible = tank.placed;
    if (placed) nav.refresh(wasX, wasZ, TANK.hd + 1);
    if (tank.placed) nav.refresh(tank.x, tank.z, TANK.hd + 1);
    armors[tanks.indexOf(tank)].sync();
  }
  /** Oyunun ve inişin tankları: biri dibinde, ötekiler çevrede. */
  function column(from) { tanks.forEach((t, i) => deploy(t, i ? TANK_AGAIN : TANK_NEAR, false, from)); }
  const away = (t) => (t.placed ? Math.hypot(t.x - me.x, t.z - me.z) : Infinity);
  /** Geride kalan, yanan ve yerleşememiş tank göz önünde olmadan yakına gelir; her seferinde bir tane. */
  function resupply() {
    const t = tanks.find((t) => !(riding && t === tank) && away(t) > (t.wreck ? TANK_WRECK : TANK_LOST) && !(t.placed && seen(t)));
    if (t) deploy(t, TANK_AGAIN, true);
  }
  function nearest() {
    if (!riding) for (const t of tanks) if (!t.wreck && (tank.wreck || away(t) < away(tank))) tank = t;
  }
  /** Paletin altında kalan siper dağılır, varil ve sandık patlar. */
  function flatten(solid) {
    const c = solid.cover;
    if (!c.grid) { unblock(solid); light(c, 0.05); return; }
    for (const u of [-0.35, 0, 0.35]) covers.damage(at.set(c.x + Math.cos(solid.rot) * u * c.w, solid.y0 + 0.5, c.z - Math.sin(solid.rot) * u * c.w), 1.6, 12);
    unblock(solid);
    const s = spots.find((o) => o.solid === solid);
    if (s) s.solid = null;
  }
  const boardable = () => tank.placed && !tank.wreck && !fpv && p.stagger <= 0 && tank.gap(me.x, me.z) < 1.9;
  function board() {
    if (p.hold) release();
    riding = true; p.busy = 0; p.busyWith = null; wield(); // yarım kalan şarjör ya da silah değişimi bırakılır
    p.vx = p.vz = p.speed = p.alert = 0; p.low = false; controls.closeSight(); soldier.setState('walk'); me.state = 'walk';
    tank.park(false); nav.refresh(tank.x, tank.z, TANK.hd + 1);
    motor = audio.engine(); audio.swap(); hud.clear(); learned('tank');
    teach('drive', 'W, S: drive. A, D: turn. Mouse: turret. Left mouse: cannon. T: get out.', 8);
  }
  function leave(spot) {
    riding = false; motor?.stop(); motor = null;
    me.x = spot.x; me.z = spot.z; me.y = groundY(me.x, me.z);
    tank.park(true); nav.refresh(tank.x, tank.z, TANK.hd + 1);
    p.vx = p.vz = p.speed = 0; p.heading = p.yaw; p.cool = Math.max(p.cool, 0.3); // topa basılı kalan tuş tüfeği ateşlemesin
    audio.swap(); hud.cross(false); showAmmo();
  }
  /** Zırha işleyen darbe; bitince mürettebat dışarı fırlar, tank yanar. */
  function pierce(hits) {
    if (practice.invincible || p.grace > 0) return;
    quiet = 0; tank.hp -= hits; render.shake(0.7); near.impact('metal', 0, 0); me.suppress = 1;
    if (tank.hp > 0) { hud.hint(tank.hp <= 3 ? 'The tank won’t take another. T: get out.' : 'The tank is hit.', 3); return; }
    const spot = tank.exit(RADIUS) ?? { x: tank.x, z: tank.z };
    tank.wreck = true; leave(spot);
    space.push(me, RADIUS, me.y); me.y = groundY(me.x, me.z);
    p.grace = DOWN.grace; p.stagger = 0.6; p.hits = Math.max(p.hits, 2); p.calm = 0;
    blast(at.set(tank.x, tank.y + 1.4, tank.z), 'tank');
    hud.hint('The tank is burning. You got out just in time.', 4);
  }
  /** Paletin önündeki düşman ezilir, dost ve sıhhiye yana çekilir. */
  function plough() {
    for (const e of [...squad.list]) {
      if (e.dead || tank.gap(e.x, e.z) > 0.3) continue;
      if (e.side === 'enemy' && Math.abs(tank.speed) > 1.2) {
        const push = new THREE.Vector3(Math.sin(tank.yaw), 0.25, -Math.cos(tank.yaw)).multiplyScalar(tank.speed * 0.5);
        fx.blood(at.set(e.x, e.y + 0.7, e.z), dir.copy(push).normalize(), 1); squad.kill(e, push); sound.bodyfall(e.x, e.z); p.kills++;
        continue;
      }
      const cos = Math.cos(tank.yaw), sin = Math.sin(tank.yaw), side = (e.x - tank.x) * cos + (e.z - tank.z) * sin, out = (side < 0 ? -1 : 1) * (TANK.hw + 0.35) - side;
      space.move(e, cos * out, sin * out, RADIUS, e.y);
    }
  }
  function bombard() {
    tank.muzzle(spot, dir); tank.fire();
    quiet = 0; fx.muzzle(spot, dir); fx.smoke(spot, 0.9); render.flash(spot, 0xffb460, 160, 0.12); render.shake(0.45);
    audio.shot('player', 0, 0, 'launcher'); near.explosion(spot.x - me.x, 0.45, spot.z - me.z); squad.hear(me.x, me.z);
    for (let i = 0; i < 2; i++) fx.dust(at.set(spot.x + (rnd() - 0.5) * 3, tank.y + 0.4, spot.z + (rnd() - 0.5) * 3));
    // Namlu duvarın içine girmişse mermi duvarda patlar
    from.set(tank.x, spot.y, tank.z);
    const wall = space.raycast(from, spot);
    if (wall) end.lerpVectors(from, spot, wall.t);
    else {
      end.copy(dir).multiplyScalar(SHOT).add(spot);
      const hit = march(spot, end, against('enemy'));
      if (hit) end.lerpVectors(spot, end, hit.t);
      fx.tracer(spot, end);
    }
    rockets.push({ pos: end.clone(), timer: wall ? 0 : spot.distanceTo(end) / SHELL_SPEED, kind: 'cannon' });
  }
  function ride(dt, now) {
    for (const name of controls.events.splice(0)) {
      if (name === 'ghost') { toggleGhost(); drift(dt); return; }
      if (name === 'map') chart.toggle();
      if (name !== 'torch') continue;
      const spot = tank.exit(RADIUS);
      if (spot) { leave(spot); trackPlayer(dt); return; }
      hud.hint('No room to get out here.', 2);
    }
    p.yaw += controls.look.yaw; p.pitch = clamp(p.pitch + controls.look.pitch, -0.6, 0.45);
    controls.look.yaw = controls.look.pitch = 0;
    p.kickPitch = p.kickYaw = p.bloom = 0; p.cool -= dt; p.stagger -= dt; p.grace -= dt; mend(dt);
    me.suppress = Math.max(0, me.suppress - dt * 0.5);
    controls.move(step);
    tank.drive(dt, Math.sign(step.z), Math.sign(step.x));
    me.x = tank.x; me.z = tank.z; me.y = tank.y; p.heading = tank.yaw; plough();
    const pace = Math.abs(tank.speed) / TANK.forward;
    motor.set(Math.min(1, 0.15 + (step.x || step.z ? 0.35 : 0) + pace * 0.5), Math.min(1, pace + Math.abs(tank.turn) * 0.25));
    if (rnd() < pace * dt * 2.2 && !render.climate.wet) fx.dust(at.set(tank.x - Math.sin(tank.yaw) * 4, tank.y + 0.4, tank.z + Math.cos(tank.yaw) * 4));
    trackPlayer(dt); findAim(); tank.aimAt(aim, dt);
    if (controls.fire(now) && !tank.load) bombard();
    armors[tanks.indexOf(tank)].sync();
    // Artı, kule dönerken ve mermi sürülürken açılır
    hud.cross(true, 0.004 + (tank.steady ? 0 : 0.03) + 0.05 * tank.load / TANK.load, false, innerHeight * .5 / Math.tan(render.camera.fov * Math.PI / 360));
    hud.offer('');
  }

  /** Oyunun başındaki asker: elinde M416, sırtında RPG ve dron. */
  function enlist(x, z, yaw) {
    Object.assign(me, { x, z, y: groundY(x, z), yaw, state: 'walk', suppress: 0, dead: false });
    gear = createLoadout({ endless: true });
    soldier = createSoldier({ side: 'player', seed: 7, groundY: (x, z) => (dropping && !drop.grounded ? soldier.group.position.y : groundY(x, z)), appearance: uniform });
    soldier.onBleed = (pos) => fx.drip(pos);
    soldier.group.position.set(me.x, me.y, me.z);
    soldier.setFacing(Math.PI / 2 - yaw, true);
    scene.add(soldier.group);
    p = {
      zoom: 1, scope: false, open: 0, hits: 0, hurt: 0, stagger: 0, tired: 0, kills: 0,
      vx: 0, vz: 0, speed: 0, steps: soldier.steps, low: false, hold: null, out: 0, heading: yaw, alert: 0,
      cool: 0, streak: 0, bloom: 0, busy: 0, busyWith: null, clicked: false, seated: false, thrown: false, look: 0, looked: false, // look: şarjör ne kadar elde (0..1) · looked: V bırakılmadan yeniden çıkmaz
      yaw, pitch: 0, kickYaw: 0, kickPitch: 0, pose: 0, hole: null, check: 0, blocked: false, onEnemy: false,
      calm: 0, dread: 0, down: null, grace: 0, torch: false, drones: 1, refit: 0, // calm: son isabetten beri · down: yerde, yardım bekliyor · refit: yeni drona kalan
    };
    soldier.setDrone(p.drones); wield();
    render.setHurt(0); render.setSuppress(0); controls.closeSight();
    render.setView({ x: me.x, y: me.y, z: me.z, mode: 'walk', yaw, pitch: 0, free: true });
    showAmmo();
  }

  function begin() {
    controls.look.yaw = controls.look.pitch = 0;
    phase = 'play'; clock = 0; hud.card(null);
    if (flyable) takeOff(); else briefing();
  }
  const briefing = () => teach('move', 'WASD: move. Shift: sprint. Space: take cover. Right mouse: aim. M: map.', 9);

  // ---- Uçaktan atlayış ----
  function takeOff() {
    dropping = true; called = warned = false; tilt = 0; p.pitch = -0.32; hud.clear();
    drop.start(me.x, me.z, p.yaw); chart.wide(true, me.x, me.z); roar = audio.jet(); rush = audio.rush();
    hud.hint('A, D: steer the jet. Pick your area on the map. Space: jump.', 9);
  }
  /** Bölgenin adı: çatışmaya inmeden nereye düşeceğini bil. */
  const place = (x, z) => map.world.label(cell(x), cell(z));
  function descend(dt) {
    for (const name of controls.events.splice(0)) if (name === 'cover') drop.act();
    controls.move(step);
    const { jet, rig } = drop, was = jet.yaw, flying = drop.stage === 'jet';
    p.yaw += controls.look.yaw + (drop.stage === 'chute' ? step.x * 1.15 * dt : 0); p.pitch = clamp(p.pitch + controls.look.pitch, -1.45, 0.7);
    if (Math.abs(controls.look.pitch) > 0.02) tilt = 0; // fareyi oynatan kendi bakar
    if (tilt > 0) { tilt -= dt; p.pitch = damp(p.pitch, tiltTo, 3, dt); }
    controls.look.yaw = controls.look.pitch = 0;
    const input = { turn: step.x, gas: step.z, dive: step.sprint, brake: !!controls.holding('Space'), yaw: p.yaw, pitch: p.pitch };
    const done = drop.update(dt, input, soldier), high = Math.max(0, drop.high);
    if (flying) p.yaw += jet.yaw - was; // bakış uçakla döner
    me.x = rig.x; me.z = rig.z; me.yaw = p.yaw; me.suppress = 0;
    me.y = drop.grounded ? groundY(me.x, me.z) : rig.y - 1.36;
    p.heading = p.yaw;
    roar?.set(right(jet.x - me.x, jet.z - me.z), Math.hypot(jet.x - me.x, jet.y - me.y, jet.z - me.z), flying ? 0.55 : 1);
    if (flying) {
      const sin = Math.sin(jet.yaw), cos = Math.cos(jet.yaw);
      plan.reach = footprint(me.x, me.z, jet.yaw); plan.landing = null;
      hud.wave(`Below: ${place(me.x, me.z)}  ·  Ahead: ${place(me.x + sin * 150, me.z - cos * 150)}`, 0.2);
    } else if (!drop.grounded) {
      const spot = rig.spot && high < 26 ? rig.spot : forecast(rig, high, input);
      plan.reach = null; plan.landing = spot;
      hud.wave(`Landing: ${place(spot.x, spot.z)}  ·  ${Math.round(high)} m`, 0.2);
      if (!warned && drop.stage === 'chute' && high < 24) { warned = true; hud.hint('Hold Space before you land: brake.', 4); }
    }
    if (!called && drop.stage === 'chute' && high < 45) { // iniş yeri belli: çevresine iki taraf
      called = true; arrivals.length = 0; column(plan.landing); // tanklar inilecek yere önceden konur, gözünün önünde belirmesin
      for (let i = squad.count('ally'); i < 3; i++) reinforce('ally');
      for (let i = squad.count('enemy'); i < 4; i++) reinforce('enemy');
    }
    const view = drop.camera(dt), aloft = Math.max(0, high - 4);
    if (view.near > 0) p.pitch = damp(p.pitch, -0.06, 2.4 * view.near, dt);
    // Bulutun içinde sis geri gelir, altından çıkınca yer açılır
    const deck = drop.grounded ? 0 : 1 - Math.min(1, Math.abs(high - 158) / 16);
    render.setThin(drop.grounded ? 0 : smoothstep(aloft, 0, 36) * (1 + 0.15 * smoothstep(aloft, 40, 120)) * (1 - 0.8 * deck));
    const wind = Math.hypot(rig.vx, rig.vy, rig.vz);
    rush?.set(flying ? 0.12 : drop.stage === 'climb' ? 0.4 : drop.grounded ? 0 : clamp(wind / 46, 0, 1.2), drop.stage === 'chute' ? clamp(1.25 - rig.fill, 0.12, 1) + 0.25 * rig.brake : 0);
    audio.breath(drop.stage === 'jet' ? 0.2 : drop.stage === 'fall' ? 0.95 : 0.6);
    if (done) { touchDown(); return; }
    render.setView({ mode: 'ghost', free: true, pos: view.eye, fov: view.fov, roll: view.roll, x: me.x, y: groundY(me.x, me.z), z: me.z, yaw: view.yaw, pitch: view.pitch });
    render.track(dt, time, 0);
  }
  function touchDown() {
    dropping = false; render.setThin(0); rush?.stop(); rush = null; me.y = groundY(me.x, me.z); me.state = 'walk'; soldier.setState('walk'); p.stagger = 0; p.low = false; p.grace = DOWN.grace;
    p.vx = p.vz = p.speed = 0; plan.reach = plan.landing = null; chart.wide(false);
    nearest(); if (away(tank) > TANK_AGAIN[1]) column();
    showAmmo(); briefing(); trackPlayer(0);
  }

  // ---- Öğretme: her yazı bir kez, yapınca söner ----
  function teach(id, line, seconds = 5) {
    if (taught.has(id)) return;
    taught.add(id); lesson = id; hud.hint(line, seconds);
  }
  function learned(id) { taught.add(id); if (lesson === id) { lesson = null; hud.hideHint(); } }

  // ---- Mermi ----
  /** Yoldaki ilk şey; duvarlar dahil. */
  function march(a, b, targets) {
    env.targets = targets;
    const hit = trace(a, b, env), wall = space.raycast(a, b);
    // Araç hem katı hem prop'tur: aynı yerdeyse hasarı prop alsın
    return wall && (!hit || wall.t < hit.t - 0.004) ? { kind: 'wall', t: wall.t, material: wall.solid.material } : hit;
  }
  function fly(a, b, targets, power) {
    const hit = march(a, b, targets);
    if (hit) b.lerpVectors(a, b, hit.t);
    dir.subVectors(b, a).normalize();
    if (!hit || hit.kind === 'target') return hit;
    const material = hit.material ?? (hit.kind === 'cover' ? hit.cover.material : hit.kind === 'prop' ? (hit.prop.type === 'crate' ? 'wood' : 'metal') : 'mud');
    fx.impact(b, dir, material); sound.impact(material, b.x, b.z);
    if (hit.kind === 'cover') covers.damage(b, 0.1, power);
    if (hit.kind === 'prop') harm(hit.prop, power);
    return hit;
  }
  function harm(prop, amount) {
    if (prop.dead || prop.lit) return;
    prop.hp = (prop.hp ?? PROP_HP[prop.type]) - amount;
    if (prop.hp <= 0) light(prop, 0.05);
  }
  function light(prop, delay) { prop.lit = true; fuses.push({ prop, timer: delay }); }

  const mine = { hitTest(a, b) { // oyuncunun dronu, düşman mermisine hedef
    const f = me.air, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const t = ((f.x - a.x) * dx + (f.y - a.y) * dy + (f.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz);
    return t > 0 && t < 1 && Math.hypot(a.x + dx * t - f.x, a.y + dy * t - f.y, a.z + dz * t - f.z) < 0.3 ? { part: 'drone', t } : null;
  } };
  const targets = [];
  function against(side) {
    targets.length = 0;
    if (side === 'enemy') for (const d of threats.drones) targets.push(d.target); else if (!me.dead && !dropping && phase === 'play') targets.push(me);
    if (side === 'ally' && me.air) targets.push(mine);
    for (const e of squad.list) if (!e.dead && e.side === side) targets.push(e.target);
    return targets;
  }

  /** Ekran ortasının gösterdiği nokta. Işın askerin önünden başlar: arkasındaki duvar nişanı kapatmaz. */
  function findAim() {
    render.aimRay(eye, look);
    const gap = (me.x - eye.x) * look.x + (me.z - eye.z) * look.z;
    from.copy(eye).addScaledVector(look, Math.max(0, gap / Math.max(0.3, 1 - look.y * look.y) + (p.hold ? 1 : 0.35)));
    aim.copy(from).addScaledVector(look, SHOT);
    const hit = march(from, aim, against('enemy'));
    if (hit) aim.lerpVectors(from, aim, hit.t);
    p.onEnemy = hit?.kind === 'target';
  }
  /** Göğüs hizasından nişan noktasına ilk 1.6 m kapalı mı: kendi siperi ya da burnunun dibindeki duvar. */
  function shut(height, side = 0) {
    chest.set(me.x + Math.cos(p.yaw) * side, me.y + height, me.z + Math.sin(p.yaw) * side);
    to.subVectors(aim, chest).setLength(1.6).add(chest);
    return !!covers.raycast(chest, to) || !!space.raycast(chest, to);
  }
  const LEANS = [0.1, 0.24, -0.04, 0.38, -0.18];
  function findHole() {
    if (gear.gun.weapon === 'launcher' || p.hold.tall) return null;
    for (const lean of LEANS) if (!shut(0.86, lean)) return lean;
    return null;
  }

  const aimSpread = (gun) => (p.scope ? gun.scoped ?? gun.spread * SIGHTED.spread : gun.spread) + p.bloom + 0.004 * p.speed;

  function shoot(dtShot) {
    const { weapon } = gear.gun, gun = WEAPONS[weapon], blind = me.state === 'blind';
    p.cool = gun.rate + (p.cool >= -dtShot ? p.cool : 0);
    if (!practice.ammo) gear.gun.mag--;
    p.streak++; quiet = 0; controls.fired();
    soldier.muzzle(spot);
    dir.subVectors(aim, spot).normalize();
    fx.muzzle(spot, dir); render.flash(spot, 0xffb460, p.scope ? 2.6 : 8, 0.062);
    render.kick(recoilImpulse(weapon, p.streak) * practice.recoil);
    render.shake(gun.climb * 5 * practice.recoil);
    soldier.kick(); soldier.ejector(at);
    fx.casing(at, end.set(Math.cos(p.yaw) * 0.9, 0.7, Math.sin(p.yaw) * 0.9));
    audio.shot('player', 0, 0, weapon); squad.hear(me.x, me.z);
    if (gun.bolt) { soldier.boltCycle(gun.bolt); audio.bolt(); }
    if (weapon !== 'launcher') audio.casing();

    // Namlu duvarın ya da siperin öte yüzüne geçmişse mermi gövdeden çıkar: içinden geçilmez
    chest.set(me.x, spot.y, me.z);
    const through = !blind && (space.raycast(chest, spot) || covers.raycast(chest, spot));
    const start = through ? chest : spot;
    const spread = (blind ? BLIND : aimSpread(gun)) + 0.012 * me.suppress;
    p.bloom = Math.min(0.022, p.bloom + gun.bloom);
    let best = null;
    for (let i = 0; i < (gun.pellets ?? 1); i++) {
      const r = spread * Math.sqrt(rnd()), a = rnd() * Math.PI * 2;
      from.copy(start);
      to.subVectors(aim, from).normalize();
      // Sapma nişan çizgisine dik düzlemde: her yöne bakarken aynı genişlik
      const cx = -to.z, cz = to.x, l = Math.hypot(cx, cz) || 1;
      end.set(to.x + cx / l * Math.cos(a) * r, to.y + Math.sin(a) * r, to.z + cz / l * Math.cos(a) * r).normalize().multiplyScalar(SHOT).add(from);
      const result = weapon === 'launcher' ? launch() : land(gun, blind);
      if (result && (!best || result === 'kill' || (result === 'head' && best === 'hit'))) best = result;
    }
    if (best) hud.hit(best);
    const climb = gun.climb * practice.recoil * (blind ? 1.5 : p.scope ? SIGHTED.climb : 1), side = (rnd() - 0.45) * climb * 0.7;
    p.pitch += climb * 0.35; p.yaw += side * 0.35;
    p.kickPitch += climb * 0.65; p.kickYaw += side * 0.65;
    showAmmo();
  }

  function land(gun, blind) {
    at.copy(end);
    const hit = fly(from, at, against('enemy'), gun.power);
    if (p.streak % 3 === 1 || !gun.bloom) fx.tracer(spot, at);
    for (const e of squad.list) if (!e.dead && e.side === 'enemy' && passDistance(from, at, e.x, e.y + 1, e.z) < 1.4) squad.suppress(e, (blind ? 0.3 : 0.22) * (gun.pellets ? 0.3 : gun.power));
    if (hit?.kind !== 'target') return null;
    if (hit.target.drone) {
      fx.impact(at, dir, 'metal'); sound.impact('metal', at.x, at.z);
      return threats.hit(gun.damage, hit.target.drone) ? 'kill' : 'hit';
    }
    const head = hit.part === 'head';
    fx.blood(at, dir, head ? 1 : 0.55);
    if (head) sound.headshot(at.x, at.z); else sound.impact('flesh', at.x, at.z);
    const result = squad.hit(hit.target.e, hit.part, at.copy(dir).multiplyScalar(2.8).setY(0.6), gun.damage);
    if (result === 'kill') p.kills++;
    return result === 'kill' ? 'kill' : head ? 'head' : 'hit';
  }
  function launch() {
    const hit = march(from, end, against('enemy'));
    if (hit) end.lerpVectors(from, end, hit.t);
    fx.rocket(spot, end);
    rockets.push({ pos: end.clone(), timer: from.distanceTo(end) / ROCKET_SPEED });
    return null;
  }

  // ---- Birliklerin mermisi ----
  function squadShot(e, a, b) {
    const enemy = e.side === 'enemy';
    if (enemy) chart.marks.spot(e);
    from.copy(a);
    const hit = fly(from, b, against(enemy ? 'ally' : 'enemy'), enemy ? ENEMY.power : 0.6);
    fx.tracer(a, b);
    for (const o of squad.list) if (!o.dead && o.side !== e.side && passDistance(a, b, o.x, o.y + 1.1, o.z) < 1.25) squad.suppress(o, 0.15);
    if (enemy && !me.dead && !riding && passDistance(a, b, me.x, me.y + (me.state === 'aim' ? 1.5 : 1.1), me.z) < 1.3) {
      quiet = 0;
      if (hit?.kind !== 'cover') audio.flyby(right(b.x - me.x, b.z - me.z) > 0 ? 0.6 : -0.6);
      me.suppress = Math.min(1, me.suppress + (hit?.kind === 'cover' ? 0.07 : 0.15));
    }
    if (hit?.kind !== 'target' || hit.target.drone) return false;
    if (riding && hit.target === me) { fx.impact(b, dir, 'metal'); sound.impact('metal', b.x, b.z); return false; }
    if (hit.target === mine) {
      fx.impact(b, dir, 'metal');
      if (me.air.hurt()) { blast(b, 'crash'); cutFeed(); }
      return false;
    }
    fx.blood(b, dir, 0.7); sound.impact('flesh', b.x, b.z);
    at.copy(dir).multiplyScalar(2.4).setY(0.5);
    if (hit.target === me) {
      p.threat = { x: e.x, y: e.y + 1, z: e.z, left: 1.6 };
      hurt(1, p.hold ? 'Your cover wore away. A round came through.' : me.state === 'run' ? 'Shot while running.' : 'Shot in the open.', at);
    } else squad.hit(hit.target.e, hit.part, at, enemy ? 1 : ALLY.damage);
    return true;
  }
  function enemyGrenade(a, x, z) {
    const thrown = threats.toss(a, x, z, false);
    if (thrown && Math.hypot(x - me.x, z - me.z) < 7) teach('grenade', 'Grenade. Run, or E: throw it back.', 4);
    return thrown;
  }

  function hurt(hits, cause, impulse) {
    if (practice.invincible || ghost || dropping || riding || me.dead || p.grace > 0 || phase !== 'play' || hits <= 0) return;
    quiet = 0;
    render.soil(.94, 0, 0);
    p.hits += hits; p.calm = 0; ground(); p.stagger = Math.max(.3, p.stagger); me.suppress = 1;
    render.shake(0.5); soldier.flinch(impulse);
    if (p.hits >= FREE.hits) fall(cause);
  }

  function blast(pos, kind, own = false) {
    const b = BLASTS[kind], { x, y, z } = pos, far = Math.hypot(x - me.x, z - me.z);
    pos = pos.clone(); // çağıranın geçici vektörü olabilir
    fx.explosion(pos, b.fx);
    if (y - groundY(x, z) < b.fx * .8) { atmosphere.hit(pos, b.fx); if (b.fx > .5) map.crater(x, z, b.fx); }
    if (b.fx > 0.5) fx.smoke(pos, b.fx);
    if (b.burn) { fx.burn(at.set(x, y, z), b.fx, b.burn); fires.push({ x, z, end: time + b.burn }); }
    render.flash(at.set(x, y + 0.6, z), 0xff7a2c, b.flash, 0.6);
    render.shake(b.shake * Math.max(0, 1 - far / 30));
    near.explosion(x - me.x, b.sound, z - me.z);
    if (far < 40) quiet = 0;
    const shock = Math.min(1, b.sound * 1.65 * Math.max(0, 1 - far / (9 + 10 * b.sound)));
    if (shock > .2 && !me.dead && !riding) {
      audio.ring(shock); me.suppress = Math.min(1, me.suppress + shock);
      if (shock > .42) { const reflex = .16 + .36 * shock; soldier.protect(reflex); p.stagger = Math.max(p.stagger, reflex + .08); render.soil(0, shock * render.climate.wet, shock); }
      if (shock > .5 && time > lull) hushed();
    }
    from.set(x, y + 0.5, z); to.set(me.x, me.y + 0.7, me.z);
    const walled = !!space.raycast(from, to), shielded = walled || !!covers.raycast(from, to);
    covers.damage(at.set(x, y + 0.4, z), ...b.covers);
    const down = squad.blast(pos, b.size);
    if (down && own && phase === 'play') { p.kills += down; hud.hit('kill'); }
    for (const prop of props.list) { // zincirleme
      if (prop.dead || prop.lit) continue;
      const d = Math.hypot(prop.x - x, prop.z - z);
      if (d < b.size * 1.9) light(prop, 0.12 + d * 0.06 + rnd() * 0.12);
    }
    if (riding) {
      const hits = ARMOR.has(kind) && !walled ? blastHits(Math.max(0, tank.gap(x, z)), b.size) : 0;
      if (hits && phase === 'play') pierce(hits);
      return;
    }
    // Arada duvar varsa basınç geçmez; yalnız siper bir isabet azaltır
    const hits = walled ? 0 : blastHits(Math.hypot(far, Math.max(0.3, y - me.y - 1)), b.size, shielded);
    const push = new THREE.Vector3(me.x - x, 0, me.z - z); if (push.lengthSq() < 0.01) push.x = 0.1; push.setLength(4); push.y = 3.5;
    hurt(hits === 3 ? FREE.hits : hits, b.cause, push);
  }

  /** Büyük patlamanın ardı: herkes yere yapışır, toz havada asılı kalır, ses yavaş döner. */
  function hushed() {
    lull = time + 25; audio.aftermath();
    for (const e of squad.list) if (Math.hypot(e.x - me.x, e.z - me.z) < 35) squad.suppress(e, 1.3);
    for (let i = 0; i < 6; i++) { const a = rnd() * Math.PI * 2, r = 1.5 + rnd() * 3; fx.dust(at.set(me.x + Math.cos(a) * r - 1.5, me.y + 0.4 + rnd() * 1.3, me.z + Math.sin(a) * r)); }
  }

  function topple(cover, x, z, dirX, dirZ, length) {
    const y = groundY(x, z);
    sound.treeFall(x, z); render.shake(0.5 * Math.max(0, 1 - Math.hypot(x - me.x, z - me.z) / 25));
    from.set(x, y + 0.5, z); to.set(x + dirX * length, y + 0.5, z + dirZ * length);
    for (const e of [...squad.list]) if (!e.dead && passDistance(from, to, e.x, y + 0.5, e.z) < 0.6) squad.kill(e, at.set(dirX * 2, -1, dirZ * 2));
    if (!me.dead && passDistance(from, to, me.x, y + 0.5, me.z) < 0.55) hurt(FREE.hits, 'A tree fell on you.', new THREE.Vector3(dirX * 2, -1, dirZ * 2));
  }

  // ---- Yerde kalma ----
  /** Ağır yara: asker düştüğü yerde kalır, kıpırdayamaz, savaş sürer. */
  function fall(cause) {
    ground(); if (p.hold) release(); controls.closeSight();
    me.dead = true; me.state = 'crawl'; soldier.setState('crawl');
    p.zoom = 1; p.scope = false; p.open = p.vx = p.vz = p.speed = p.alert = p.busy = 0; p.busyWith = null; wield();
    p.down = { time: 0, wait: range(DOWN.wait), called: false };
    hud.clear(); hud.hint(cause, 3.5); audio.bodyfall(0, 0); audio.music('death');
    if (!squad.count('ally')) reinforce('ally');
  }
  function lie(dt) {
    const d = p.down;
    if (controls.events.splice(0).includes('map')) chart.toggle();
    // Gövde yattığı yönde kalır, yalnız baş döner
    p.yaw += controls.look.yaw; p.pitch = clamp(p.pitch + controls.look.pitch, -0.35, 0.75);
    controls.look.yaw = controls.look.pitch = 0;
    d.time += dt; p.stagger -= dt; p.kickPitch = p.kickYaw = 0; me.suppress = Math.max(0, me.suppress - dt * 0.16);
    if (rnd() < dt * 3) fx.drip(at.set(me.x + (rnd() - 0.5) * 0.5, me.y + 0.25, me.z + (rnd() - 0.5) * 0.5));
    if (!d.called && d.time > d.wait) { d.called = true; squad.rescue(DOWN.limit - DOWN.bind - d.time); }
    if (d.called && !squad.aiding) rise();
    trackPlayer(dt);
  }
  /** Sarıldı: aynı yerde, aynı silahlarla ayağa kalkar, hemen koşabilir. */
  function rise() {
    p.down = null; p.hits = 1; p.calm = 0; p.grace = DOWN.grace; p.low = false;
    me.dead = false; me.state = 'walk'; me.suppress = 0; soldier.setState('walk');
    audio.music(null); p.dread = 0; showAmmo(); hud.hint(`“On your feet. I’m ${nextMan().name}.”`, 4);
  }
  function visible(a, b) {
    from.set(a.x, groundY(a.x, a.z) + 1.5, a.z); to.set(b.x, groundY(b.x, b.z) + 1.4, b.z);
    return !space.raycast(from, to);
  }

  // ---- Oyuncunun yaptıkları ----
  function work(name, seconds) { p.busy = seconds; p.busyWith = name; }
  function reload() {
    if (p.busy > 0) return;
    if (!gear.canLoad) return;
    const { reload: seconds } = WEAPONS[gear.gun.weapon], { mag } = gear.gun;
    const from = gear.gun.weapon !== 'launcher' && p.look > 0.5 ? 0.25 : 0; // şarjör zaten elde: doğrudan yeleğe gider
    work('reload', seconds * (1 - from)); p.seated = false; p.looked = p.look > 0; p.look = 0;
    soldier.reload(seconds, { from, rounds: WEAPONS[gear.gun.weapon].mag, keep: mag > 0 }); audio.reload(); learned('mag');
  }
  /** Yeni şarjör yuvaya oturunca değişim kesinleşir; öncesinde kesilirse eskisi silahta kalır. */
  function seatMag() { if (!p.seated) { p.seated = true; gear.load(); } }
  /** V basılıyken şarjör elde. Ateş ya da darbe onu yerine oturtur. */
  function inspect(dt, now) {
    const held = controls.holding('KeyV');
    if (!held) p.looked = false;
    const want = held && !p.looked && p.busy <= 0 && !fpv && p.stagger <= 0 && !controls.fire(now);
    if (want && !p.look) { controls.closeSight(); p.alert = 0; audio.magazine(true); learned('mag'); }
    if (!want && held && p.look) p.looked = true;
    const was = p.look;
    p.look = clamp(was + (want ? dt / CHECK.out : -dt / CHECK.in), 0, 1);
    if (was > 0.35 && p.look <= 0.35) audio.magazine(false);
    soldier.inspect(p.look);
  }
  function finish() {
    if (p.busyWith === 'reload') seatMag();
    if (p.busyWith === 'swap') wield();
    if (p.busyWith) p.streak = 0;
    p.busyWith = null; showAmmo();
  }
  function swap() {
    if (fpv || p.busyWith === 'swap' || !gear.swap()) return;
    p.streak = 0; p.bloom = 0; controls.closeSight(); p.looked = true;
    if (p.busyWith === 'reload' || p.look) wield();
    else if (!soldier.swapWeapons(SWAP)) wield();
    work('swap', SWAP); audio.swap(); learned('swap'); showAmmo();
  }
  function wield() { p.look = 0; soldier.setWeapon(gear.gun.weapon); soldier.setBack(gear.back?.weapon ?? null, !gear.back?.mag); }
  /** Mermi ekrana yazılmaz: şarjörde ve yelekte görünür. Değişim sürerken modeli hareketin kendisi günceller. */
  function showAmmo() {
    const { mag, weapon } = gear.gun;
    if (!p.busyWith) soldier.setAmmo(mag, WEAPONS[weapon].vest);
  }
  /** E: ayağının dibindeki bombayı baktığı yere geri atar. */
  function use() {
    const g = threats.reach(me);
    if (!g) return;
    threats.drop(g); soldier.throwGrenade(0.5); learned('grenade'); fling();
  }
  /** G: el bombası. Sayısı sınırsız; atış sürerken ateş edilmez, o sırada yere düşerse bomba elden çıkmaz. */
  function throwGrenade() {
    if (p.busy > 0 || p.look || p.stagger > 0) return;
    from.set(me.x, me.y + 1.5, me.z); to.set(me.x + Math.sin(p.yaw) * 1.6, me.y + 1.5, me.z - Math.cos(p.yaw) * 1.6);
    if (space.raycast(from, to, { covers: true })) { hud.hint('No room to throw.', 1.5); return; } // duvardan ayağının dibine dönmesin
    if (!soldier.throwGrenade(THROW)) return;
    p.thrown = false; work('grenade', THROW); audio.swap();
  }
  /** Bomba elden çıkar, bakılan yere gider. */
  function fling() {
    from.set(me.x, me.y + 1.5, me.z);
    const d = clamp(Math.hypot(aim.x - me.x, aim.z - me.z), 9, 32);
    threats.toss(from, me.x + Math.sin(p.yaw) * d, me.z - Math.cos(p.yaw) * d, true);
  }

  // ---- Oyuncunun dronu ----
  /** 3: çömel, dronu çıkar, gözlüğü tak. Hazırlıkta yeniden basılırsa vazgeçer. */
  function toggleDrone() {
    if (fpv) { if (fpv.stage === 'prep') { ground(); soldier.cancel(); } return; }
    if (!p.drones) { hud.hint('Next drone isn’t ready yet.', 1.5); return; }
    if (p.busy > 0 || p.look || p.stagger > 0) return;
    controls.closeSight(); p.alert = 0; p.vx = p.vz = 0;
    fpv = { stage: 'prep', timer: 0, on: false, worn: false, armed: false, flight: null, sound: null };
  }
  /** Uçuş biter, bakış bedene döner. Vurulma ve ölüm de buradan keser. */
  function ground() {
    if (!fpv) return;
    if (me.air) p.refit = FPV.again;
    if (fpv.flight) fpv.flight.dead = true;
    fpv.sound?.stop(); audio.feed(null); hud.feed(null); me.air = null; fpv = null;
  }
  function prepare(dt) {
    fpv.timer += dt;
    if (fpv.stage === 'back') { if (fpv.timer > FPV.back) fpv = null; return; }
    if (!fpv.on) { if (soldier.droneOut(FPV.prep)) { fpv.on = true; fpv.timer = 0; } else if (fpv.timer > 0.8) fpv = null; return; }
    if (!fpv.worn && fpv.timer > FPV.prep * 0.5) { fpv.worn = true; audio.goggles(); }
    if (fpv.timer < FPV.prep) return;
    from.set(me.x, me.y + 0.5, me.z);
    let a = 0;
    for (const side of [0, 1.2, -1.2, Math.PI]) { // önü siperse yanından kalkar
      a = p.yaw + side; to.set(me.x + Math.sin(a) * 0.9, me.y + 0.5, me.z - Math.cos(a) * 0.9);
      if (!space.raycast(from, to, { covers: true })) break;
      to.copy(from);
    }
    soldier.piloting(true); soldier.setDrone(p.drones = 0); showAmmo();
    fpv.stage = 'air'; fpv.timer = 0; fpv.sound = near.drone();
    fpv.flight = me.air = createFlight({ space, groundY, bounds: map.bounds, from: to, yaw: p.yaw });
    controls.look.yaw = controls.look.pitch = 0; hud.cross(false); hud.offer('');
    hud.hint('Mouse: steer. W, S: speed. Left mouse: detonate. 3: let go.', 5);
  }
  /** Yayın bir an karlanır, sonra beden görünür. */
  function cutFeed() {
    if (fpv?.stage !== 'air') return;
    fpv.stage = 'static'; fpv.timer = 0; fpv.flight.dead = true; me.air = null; p.refit = FPV.again; fpv.sound.stop(); hud.feed(null); hud.hideHint();
  }
  /** Beden siperde kalır ve vurulabilir; fare ve W/S dronu sürer. */
  function pilot(dt, now) {
    const f = fpv.flight, asked = controls.events.splice(0), { yaw, pitch } = controls.look;
    controls.look.yaw = controls.look.pitch = 0;
    if (asked.includes('map')) chart.toggle();
    p.cool -= dt; p.stagger -= dt; p.streak = 0; p.speed = 0; me.suppress = Math.max(0, me.suppress - dt * 0.34);
    fpv.timer += dt;
    if (fpv.stage === 'static') {
      if (fpv.timer > 0.5) {
        ground();
        if (!soldier.droneIn(FPV.back)) soldier.piloting(false);
        fpv = { stage: 'back', timer: 0 };
        trackPlayer(dt); return;
      }
    } else {
      controls.move(step);
      const end = f.update(dt, yaw, pitch, step.z, me);
      if (!controls.fire(now)) fpv.armed = true; // hazırlıktan kalan basış patlatmasın
      let boom = end === 'hit' || (fpv.armed && controls.fire(now) && !f.rising);
      for (const e of squad.list) if (!e.dead && e.side === 'enemy' && f.y < e.y + 1.9 && Math.hypot(e.x - f.x, e.z - f.z) < 0.8) boom = true;
      const dx = f.x - me.x, dz = f.z - me.z;
      fpv.sound.set(dx, Math.hypot(dx, f.y - me.y, dz), clamp(f.speed / 20, 0.35, 1), dz);
      hud.feed(f.battery, f.signal);
      if (boom) { spot.set(f.x, f.y, f.z); cutFeed(); blast(spot, 'fpv', true); }
      else if (end === 'lost' || asked.includes('drone')) { spot.set(f.x, groundY(f.x, f.z) + 0.2, f.z); cutFeed(); blast(spot, 'crash'); }
      if (!fpv) return; // kendi patlaması bedeni vurdu
    }
    const signal = fpv.stage === 'air' ? f.signal : 0.05;
    audio.feed(signal);
    render.setView({ mode: 'fpv', free: true, pos: f, x: me.x, y: me.y, z: me.z, yaw: f.yaw, pitch: f.pitch, roll: f.roll, signal });
    render.track(dt, time, 0);
  }

  // ---- Siper ----
  function toggleCover() {
    if (p.hold) { release(); return; }
    const found = space.findCover(me, p.yaw, 3);
    if (!found) return;
    p.hold = found; p.low = false; p.vx = p.vz = 0; p.check = 0; audio.step(); learned('cover'); learned('move');
    teach('leave', found.tall ? 'Slide to the edge, right mouse: lean out. Space: leave cover.' : 'Right mouse: stand and aim. Left mouse: blind fire. Space: leave cover.', 6);
  }
  function release() { p.hold = null; p.out = 0; p.hole = null; soldier.setLean?.(0); }

  /** Siperde yaslanma, kayma ve uçtan çıkma. */
  function holdCover(dt, standing) {
    const h = p.hold;
    if (h.solid.cover?.grid && covers.integrity(h.solid.cover) < 0.12) { unblock(h.solid); return; }
    const want = step.x * (Math.cos(p.yaw) * h.tx + Math.sin(p.yaw) * h.tz) + step.z * (Math.sin(p.yaw) * h.tx - Math.cos(p.yaw) * h.tz);
    if (!standing && Math.abs(want) > 0.35) space.slide(h, Math.sign(want) * FREE.slide * dt);
    // Yüksek siperin üstünden ateş edilmez: nişan alınca yakın uca kayar ve oradan taşar
    const aiming = standing && h.tall;
    if (aiming && !h.edge) { const left = h.along - h.min, r = h.max - h.along; if (Math.min(left, r) < 2.2) space.slide(h, (r < left ? 1 : -1) * FREE.sprint * 0.6 * dt); }
    p.out = damp(p.out, aiming && h.edge ? h.edge * 0.62 : 0, 13, dt);
    const lean = h.tall ? 0.07 : 0; // omuz yüksek duvara değsin
    const gx = h.x + h.tx * p.out - h.nx * lean, gz = h.z + h.tz * p.out - h.nz * lean, k = 1 - Math.exp(-13 * dt), x = me.x, z = me.z;
    space.move(me, (gx - me.x) * k, (gz - me.z) * k, RADIUS * 0.8, me.y);
    p.speed = Math.hypot(me.x - x, me.z - z) / dt;
    soldier.setLean?.(h.tall ? h.edge || (want < 0 ? -1 : 1) : 0);
  }

  function walk(dt, aiming) {
    const run = step.sprint && step.z > 0.3 && !aiming && !p.low && p.busyWith !== 'reload' && !p.look;
    const top = fpv ? 0 : p.stagger > 0.2 ? 0.9 : aiming || p.look ? FREE.aim : p.low ? FREE.crouch : run ? FREE.sprint : FREE.jog;
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), k = 1 - Math.exp(-(step.x || step.z ? 8 : 11) * dt);
    p.vx += ((step.x * cos + step.z * sin) * top - p.vx) * k;
    p.vz += ((step.x * sin - step.z * cos) * top - p.vz) * k;
    const x = me.x, z = me.z;
    space.move(me, p.vx * dt, p.vz * dt, RADIUS, me.y);
    p.speed = Math.hypot(me.x - x, me.z - z) / dt;
    if (p.speed > 0.4) p.heading = Math.atan2(me.x - x, z - me.z);
    p.tired = clamp(p.tired + dt * (run ? 0.12 : -0.1), 0, 1);
    if (p.speed > 1) learned('move');
    if (soldier.steps !== p.steps) { p.steps = soldier.steps; audio.step(); }
  }

  /** Ateşten uzakta yavaşça toparlanır. */
  function mend(dt) { if ((p.calm += dt) > FREE.calm + FREE.heal && p.hits) { p.hits--; p.calm = FREE.calm; } }
  function updatePlayer(dt, now) {
    for (const name of controls.events.splice(0)) {
      if (name === 'ghost') { if (fpv) { ground(); soldier.cancel(); } toggleGhost(); drift(dt); return; }
      if (name === 'drone') toggleDrone();
      if (fpv && name !== 'map') continue;
      if (name === 'cover') toggleCover();
      else if (name === 'map') chart.toggle();
      else if (name === 'torch' && boardable()) { board(); ride(dt, now); return; }
      else if (name === 'torch') { p.torch = !p.torch; audio.empty(); learned('torch'); }
      else if (name === 'crouch') { if (!p.hold) p.low = !p.low; }
      else if (name === 'reload') reload();
      else if (name === 'use') use();
      else if (name === 'grenade') throwGrenade();
      else if (name === 'swap' || (name === 'slot0' && gear.held) || (name === 'slot1' && !gear.held)) swap();
    }
    p.yaw += controls.look.yaw / p.zoom;
    p.pitch = clamp(p.pitch + controls.look.pitch / p.zoom, -0.75, 0.75);
    controls.look.yaw = controls.look.pitch = 0;
    const back = WEAPONS[gear.gun.weapon].recovery;
    p.kickPitch = damp(p.kickPitch, 0, back, dt); p.kickYaw = damp(p.kickYaw, 0, back, dt);
    p.cool -= dt; p.stagger -= dt; p.check -= dt; p.alert -= dt;
    p.bloom = damp(p.bloom, 0, 5, dt);
    if (p.cool < -0.35) p.streak = 0;
    if (p.busy > 0) {
      p.busy -= dt;
      if (p.busyWith === 'reload' && p.busy <= WEAPONS[gear.gun.weapon].reload * (1 - SEAT)) seatMag();
      if (p.busyWith === 'grenade' && !p.thrown && p.busy <= THROW * 0.4) { p.thrown = true; fling(); }
      if (p.busy <= 0) finish();
    }
    inspect(dt, now);
    if (!gear.gun.mag && p.cool < -0.15 && !fpv && !p.look && p.stagger <= 0) reload(); // boş silah kendiliğinden dolar

    p.grace -= dt; mend(dt);

    controls.move(step);
    const free = !fpv && !p.look && p.stagger <= 0, trigger = controls.fire(now), loaded = gear.gun.mag > 0 && p.busy <= 0 && !p.look;
    if (!trigger) p.clicked = false;
    else if (!loaded && p.busy <= 0 && !p.look && !p.clicked) { p.clicked = true; audio.empty(); }
    const standing = free && controls.stand;
    if (free && trigger && loaded && !p.hold) p.alert = 0.7; // nişan almadan ateş: silah bir süre omuzda kalır
    if (p.hold) holdCover(dt, standing);
    if (!p.hold) walk(dt, standing || p.alert > 0);
    me.y = groundY(me.x, me.z);
    for (const e of squad.list) { // iç içe geçmesinler: oyuncu değil, öteki kenara çekilir
      const dx = e.x - me.x, dz = e.z - me.z, d = Math.hypot(dx, dz);
      if (!e.dead && d < 0.7 && d > 0.01) space.move(e, dx / d * (0.7 - d), dz / d * (0.7 - d), RADIUS, e.y);
    }

    let state;
    if (p.hold) {
      state = standing ? 'aim' : p.hold.tall && !fpv ? 'lean' : 'crouch';
      if (!standing) {
        if (p.check <= 0) { findAim(); p.check = 0.12; p.hole = findHole(); }
        const last = me.state === 'blind' || me.state === 'crouchAim';
        if (free && trigger && loaded && (!p.hold.tall || p.hold.edge)) state = p.hole === null ? 'blind' : 'crouchAim';
        else if (free && loaded && p.cool > -0.25 && last) state = me.state;
      }
    } else {
      state = standing || p.alert > 0 ? 'aim' : p.low || fpv ? 'crouch' : p.speed > 2.7 ? 'run' : 'walk';
    }
    const gun = WEAPONS[gear.gun.weapon], optic = OPTICS[gear.sight];
    p.open = state === 'aim' && standing && p.busy <= 0 && controls.sighted(now) ? p.open + dt : 0;
    p.scope = !!optic && p.open > optic.open; p.zoom = p.scope ? optic.zoom : 1;
    if (state !== me.state) { p.pose = 0; soldier.setState(state); }
    me.state = state;
    soldier.setFacing(Math.PI / 2 - (p.hold ? Math.atan2(-p.hold.nx, p.hold.nz) : p.speed > 0.4 ? p.heading : p.heading = settle(p.heading, p.yaw)));
    trackPlayer(dt);
    findAim();
    if (state === 'aim' || state === 'blind' || state === 'crouchAim') {
      p.pose += dt;
      soldier.aimAt(aim);
      if (p.pose < 0.25) p.blocked = false;
      else { soldier.muzzle(spot); p.blocked = state === 'aim' && shut(spot.y - me.y, 0.12); }
      const ready = gun.pellets || gun.bloom ? PLAYER.raise : 0.35;
      if (trigger && loaded && !(p.blocked && gear.gun.weapon === 'launcher') && p.cool <= 0 && p.pose >= ready) shoot(p.streak ? dt : 0);
    } else { p.pose = 0; p.blocked = false; }
    if (me.dead) return;
    if (fpv) prepare(dt);
    if (me.air) return;

    me.suppress = Math.max(0, me.suppress - dt * (p.hold && state !== 'aim' ? 0.34 : 0.16));
    const pixels = innerHeight * .5 / Math.tan(render.camera.fov * Math.PI / 360);
    hud.cross(state === 'aim' || state === 'crouchAim', aimSpread(gun) + 0.012 * me.suppress, p.blocked, pixels, p.scope);
    if (boardable() && project(tank.x, tank.y + 1.9, tank.z)) hud.offer('T: get in the tank', at.x, at.y);
    else if (call.on && Math.hypot(call.x - me.x, call.z - me.z) < 3.5 && project(call.x, call.y + 0.45, call.z)) hud.offer(call.left >= 0 ? 'Mom is calling…' : 'Mom. Missed call.', at.x, at.y); else hud.offer('');
  }
  /** Dururken gövde bakışa ancak boyun yetmeyince döner. */
  function settle(heading, yaw) {
    const d = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
    return Math.abs(d) > 0.9 ? heading + d - Math.sign(d) * 0.3 : heading;
  }
  /** Dünya noktasını ekran oranına çevirir (at.x, at.y); arkadaysa kenara iter ve false döner. */
  function project(x, y, z) {
    at.set(x, y, z).applyMatrix4(render.camera.matrixWorldInverse);
    const behind = at.z > -0.1, sx = at.x;
    if (behind) { at.set((sx >= 0 ? 1 : -1) * 2 + 0.5, 0.6, 0); return false; }
    at.applyMatrix4(render.camera.projectionMatrix);
    at.x = at.x / 2 + 0.5; at.y = 0.5 - at.y / 2;
    return true;
  }

  // ---- Serbest kamera (geliştirici) ----
  /** Asker yerinde durur ve vurulmaz, savaş sürer. */
  function toggleGhost() {
    controls.look.yaw = controls.look.pitch = 0; controls.closeSight();
    if (ghost) { ghost = null; hud.hideHint(); if (!riding) showAmmo(); return; }
    const { x, y, z } = render.camera.position;
    ghost = { pos: new THREE.Vector3(x, y + 1, z), yaw: p.yaw, pitch: p.pitch };
    p.vx = p.vz = p.speed = 0; p.alert = 0;
    render.clearEffects(); hud.clear(); hud.hint('Free camera. WASD: fly. Space, C: up, down. Shift: faster. 0: back to the soldier.', 6);
  }
  /** Bakanın yeri: uzaktakini gizleme ve harita buna göre. */
  const seat = () => ghost?.pos ?? (fpv?.flight ? fpv.flight : me);
  function drift(dt) {
    const asked = controls.events.splice(0);
    if (asked.includes('map')) chart.toggle();
    if (asked.includes('ghost')) { toggleGhost(); return; }
    const g = ghost, { x0, x1, z0, z1 } = map.bounds;
    g.yaw += controls.look.yaw; g.pitch = clamp(g.pitch + controls.look.pitch, -1.5, 1.5);
    controls.look.yaw = controls.look.pitch = 0;
    controls.move(step);
    const v = (step.sprint ? 32 : 11) * dt, flat = Math.cos(g.pitch), up = controls.holding('Space') - controls.holding('KeyC');
    g.pos.x = clamp(g.pos.x + (Math.sin(g.yaw) * flat * step.z + Math.cos(g.yaw) * step.x) * v, x0 - 30, x1 + 30);
    g.pos.z = clamp(g.pos.z + (-Math.cos(g.yaw) * flat * step.z + Math.sin(g.yaw) * step.x) * v, z0 - 30, z1 + 30);
    const floor = groundY(g.pos.x, g.pos.z);
    g.pos.y = clamp(g.pos.y + (Math.sin(g.pitch) * step.z + up) * v, floor + 0.4, floor + 90);
    render.setView({ mode: 'ghost', free: true, pos: g.pos, x: g.pos.x, y: floor, z: g.pos.z, yaw: g.yaw, pitch: g.pitch });
    render.track(dt, time, 0);
  }

  // ---- Tempo ----
  const seen = (post) => (Math.hypot(post.x - me.x, post.z - me.z) < SEEN && visible(me, post)) || (!!me.air && Math.hypot(post.x - me.air.x, post.z - me.air.z) < SEEN);
  /** Haritanın yerleri uymuyorsa: çevrede, oyuncuya yolu olan boş noktalar. Yoksa haritanın bir ucunda çatışma biter. */
  function around() {
    const out = [], { x0, x1, z0, z1 } = map.bounds;
    for (let i = 0; i < 80 && out.length < 8; i++) {
      const a = rnd() * Math.PI * 2, d = 29 + rnd() * 26, post = { x: me.x + Math.cos(a) * d, z: me.z + Math.sin(a) * d };
      if (post.x < x0 + 2 || post.x > x1 - 2 || post.z < z0 + 2 || post.z > z1 - 2) continue;
      if (nav.free(post.x, post.z) && !seen(post) && nav.path(post, me, [])) out.push(post);
    }
    return out;
  }
  function reinforce(side, count = 1) {
    const post = spawnPoint(side === 'enemy' ? map.posts.enemy : map.posts.ally, me, seen, rnd) ?? spawnPoint(around(), me, seen, rnd);
    if (!post) return false;
    for (let i = 0; i < count; i++) {
      let x = post.x, z = post.z;
      for (let k = 0; k < 8; k++) { x = post.x + (rnd() - 0.5) * 5; z = post.z + (rnd() - 0.5) * 5; if (nav.free(x, z)) break; }
      arrivals.push(nav.free(x, z) ? { side, x, z } : { side, x: post.x, z: post.z });
    }
    return true;
  }
  function happen(event) {
    if (event.type === 'patrol' || event.type === 'assault') {
      if (!reinforce('enemy', event.count)) return;
      if (event.type === 'assault' && mood.time === 'night') { flare((rnd() - 0.5) * 10); }
    }
    if (event.type === 'ally') reinforce('ally');
    if (event.type === 'drone') {
      const kind = event.kind ?? 'dive', friends = kind === 'dive' && rnd() < 0.3 ? squad.list.filter((e) => e.side === 'ally' && !e.dead) : [];
      threats.sendDrone(me, kind, friends[Math.floor(rnd() * friends.length)] ?? me);
      teach('drone', 'Drone. Shoot it, get indoors, or dodge at the last moment.', 5);
    }
    if (event.type === 'shell') threats.shell(me.x + (rnd() - 0.5) * 9, me, null, me.z + (rnd() - 0.5) * 9);
    if (event.type === 'phone') dial();
  }
  /** Keşif dronu oyuncuyu gördü: düşman yerini öğrenir, yakınına top ayarlanır. */
  function spotted() {
    if (me.dead || ghost) return;
    squad.hear(me.x, me.z); teach('scout', 'A scout drone reported your position. Move.', 4);
    const a = rnd() * Math.PI * 2, r = 4 + rnd() * 5;
    threats.shell(me.x + Math.cos(a) * r, me, null, me.z + Math.sin(a) * r);
  }

  /** Gerilim müziği: üstüne kilitlenen dron, yoğun ateş ya da ağır yara. Tehlike geçince 6 sn daha sürer. */
  function dread(dt) {
    const danger = me.suppress > 0.5 || p.hits >= FREE.hits - 1 || threats.drones.some((d) => d.prey === me && d.lock > 0 && d.phase !== 'leave' && d.phase !== 'fall');
    p.dread = clamp(p.dread + (danger ? dt / 0.7 : -dt / 6), 0, 1);
    if (p.dread === 1) audio.music('tension'); else if (!p.dread) audio.music(null, 4);
  }

  /** Oyuncunun gördüğü düşman haritaya düşer; karede bir askere bakmak yeter. */
  let scan = 0;
  function lookout() {
    const e = squad.list[scan++ % squad.list.length];
    if (!e || e.dead || e.side !== 'enemy' || ghost) return;
    const f = me.air, o = f ?? me, dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz);
    if (d > SEEN || Math.sin(o.yaw) * dx - Math.cos(o.yaw) * dz < d * (f ? 0.6 : 0.8)) return;
    if (f ? !space.raycast(f, to.set(e.x, e.y + 1, e.z)) : visible(me, e)) chart.marks.spot(e);
  }
  const plan = { x: 0, z: 0, yaw: 0, allies: [], shells: threats.shells, drones: threats.drones };
  function updateChart(dt) {
    const on = phase === 'play';
    chart.show(on);
    hud.slots(on && !ghost && !dropping && !chart.big ? [...gear.slots.map((s) => s.weapon), 'drone'] : null, fpv ? 2 : gear.held, (i) => i < 2 || p.drones > 0 || !!fpv);
    if (!on) return;
    plan.x = seat().x; plan.z = seat().z; plan.yaw = ghost ? ghost.yaw : me.air ? me.air.yaw : dropping && drop.stage === 'jet' ? drop.jet.yaw : p.yaw;
    plan.allies.length = 0;
    if (me.air) plan.allies.push(me);
    for (const e of squad.list) if (!e.dead && e.side === 'ally') plan.allies.push(e);
    plan.tanks = tanks.filter((t) => t.placed && !t.wreck); plan.near = tank;
    chart.update(dt, plan);
  }

  const state = { contact: false, enemies: 0, allies: 0, drones: 0, down: false, inside: false, open: 0.4 };
  function updatePlay(dt, now) {
    if (!p.drones && !me.air && (p.refit -= dt) <= 0) { soldier.setDrone(p.drones = 1); showAmmo(); }
    if (dropping) { descend(dt); drop.settle(dt); } else drop.drift(dt);
    if (dropping) { if (arrivals.length) { const a = arrivals.shift(); squad.spawn(a.side, a.x, a.z); } front.update(dt, mood, practice.dynamic); return; }
    if (p.down) lie(dt); else if (ghost) drift(dt); else if (riding) ride(dt, now); else if (fpv?.flight) pilot(dt, now); else updatePlayer(dt, now);
    if (phase !== 'play' || practice.freeze) return;
    if (arrivals.length) { const a = arrivals.shift(); squad.spawn(a.side, a.x, a.z); }
    state.contact = quiet === 0; quiet += dt;
    state.enemies = squad.count('enemy') + arrivals.filter((a) => a.side === 'enemy').length; state.allies = squad.count('ally') + arrivals.filter((a) => a.side === 'ally').length;
    state.drones = threats.drones.length; state.down = me.dead; state.inside = !!me.indoor; if (map.world) state.open = 1 - map.region.echo;
    nearest(); if ((search -= dt) <= 0) { search = 3; resupply(); }
    lookout(); updateCall(dt);
    if (!p.down && !ghost) dread(dt);
    const event = tempo.update(dt, state);
    if (event) happen(event);
    front.update(dt, mood, practice.dynamic);
    audio.breath(Math.min(1, 0.15 + p.tired * 0.35 + me.suppress * 0.35 + p.hits * 0.15));
    if (!ghost && !fpv?.flight) threats.warn((x, y, z, urgency) => { project(x, y, z); hud.mark(at.x, at.y, urgency); });
    if (p.threat && (p.threat.left -= dt) > 0 && !fpv?.flight) { project(p.threat.x, p.threat.y, p.threat.z); hud.mark(at.x, at.y, 0.7); }
    // Yıkılan siperin yeri açılır; karede birkaç tanesine bakmak yeter
    for (let i = 0; i < 4; i++) {
      const s = spots[tended++ % spots.length];
      if (s?.solid && covers.integrity(s.cover) < 0.12) { unblock(s.solid); s.solid = null; }
    }
  }

  function trackPlayer(dt) {
    const sway = phase === 'play' ? (p.scope ? 0 : 0.0015) + 0.009 * me.suppress + 0.004 * p.tired + 0.0012 * p.hits : 0;
    me.yaw = p.yaw;
    render.setView({
      x: me.x, y: me.y, z: me.z, free: true, weapon: gear.gun.weapon, zoom: p.zoom, optic: gear.sight,
      mode: me.dead ? 'dead' : riding ? 'tank' : p.scope ? 'scope' : me.state === 'aim' && controls.stand ? 'aim' : p.hold ? (p.hold.tall ? 'high' : 'cover') : me.state === 'run' && step.sprint ? 'run' : 'walk',
      yaw: p.yaw + p.kickYaw + Math.sin(time * 1.9) * sway / p.zoom,
      pitch: p.pitch + p.kickPitch + Math.sin(time * 2.7 + 1) * sway / p.zoom,
    });
    const close = p.look > 0 && !me.dead;
    if (close) { // göz duvarın içine girmesin
      soldier.peek(at, end); from.set(me.x, at.y, me.z);
      const wall = space.raycast(from, at, { covers: true });
      if (wall) at.lerpVectors(from, at, wall.t * 0.75);
    }
    render.setPeek(close ? smoothstep(p.look, 0.1, 1) : 0, at, end);
    const range = phase === 'play' && me.state !== 'run' && clock > dt ? render.camera.position.distanceTo(aim) : 0;
    const correction = render.track(dt, time, range);
    p.yaw += correction.x; p.pitch = clamp(p.pitch + correction.y, -.75, .75);
  }

  /** Çatı altı ve fener: düşman fenersiz karanlıktakini ancak yakından ya da ateşinden görür. */
  function updateGloom() {
    const on = me.indoor = !ghost && !dropping && map.indoor(me.x, me.z);
    render.setShelter(on && !fpv?.flight);
    if (on !== inside) { inside = on; audio.setIndoor(on); if (on && phase === 'play') teach('torch', 'It’s dark. T: flashlight. The enemy can see it too.', 5); }
    me.lit = p.torch && !me.dead; me.dark = inside && !p.torch && p.cool < -1.5;
    if (!me.lit) { render.setTorch(null); return; }
    const sin = Math.sin(me.yaw), cos = Math.cos(me.yaw), low = me.state === 'crouch' || me.state === 'crouchAim' || me.state === 'blind' ? 0.55 : 0;
    spot.set(me.x + cos * TORCH.x + sin * TORCH.z, me.y + TORCH.y - low, me.z + sin * TORCH.x - cos * TORCH.z);
    if (riding) spot.set(me.x + Math.sin(tank.yaw) * 4, me.y + 1.5, me.z - Math.cos(tank.yaw) * 4); // far burnun önünde
    render.setTorch(spot, chest.set(spot.x + sin * 10, spot.y + Math.tan(p.pitch) * 10 - 0.5, spot.z - cos * 10));
  }

  /** Açılış: karşıda süzülen düşman dronunun yayını. Asker sağda kalır, solu menüye bırakır. */
  function watched(dt) {
    const turn = p.yaw + 0.55 + 0.16 * Math.sin(time * 0.17), far = 2.8 + 0.2 * Math.sin(time * 0.23);
    chest.set(me.x, me.y + 1.2, me.z);
    at.set(me.x + Math.sin(turn) * far, me.y + 2.2 + 0.1 * Math.sin(time * 0.9), me.z - Math.cos(turn) * far);
    const wall = space.raycast(chest, at, { covers: true });
    if (wall) at.lerpVectors(chest, at, wall.t * 0.85);
    const aside = render.camera.aspect > 1 ? 0.46 : 0;
    render.setView({ mode: 'fpv', free: true, pos: at, x: me.x, y: me.y, z: me.z, yaw: turn + Math.PI - aside, pitch: -0.36, roll: 0.03 * Math.sin(time * 0.7), signal: 0.95 });
    render.track(dt, time, 0);
  }

  // ---- Akış ----
  function update(dt) {
    if (paused) { controls.events.length = 0; return; }
    if (!(dt > 0)) return;
    time += dt; clock += dt;
    const now = performance.now() / 1000;
    let fade = 1, hurtGoal = 0;
    if (phase === 'title' || phase === 'loading') {
      if (map.world && arrivals.length) {
        const a = arrivals.shift();
        squad.spawn(a.side, a.x, a.z);
      }
      if (phase === 'title') fade = 1 - smoothstep(clock, 0, .55);
      if (controls.events.splice(0).some((e) => e === 'tap' || e === 'cover') && phase === 'title') begin();
    } else if (phase === 'play') {
      updatePlay(dt, now);
      // Kurtarma kilitlenip dost yanında belirecekse bilinç bir an kararır
      const gone = p.down ? p.down.time - (DOWN.limit - DOWN.bind) : -9;
      fade = gone > -0.5 && gone < 0.8 && !squad.binding ? 1 : 0;
      hurtGoal = p.down ? 0.7 + 0.12 * Math.sin(time * 1.6) : Math.min(1, p.hits / FREE.hits);
    }
    p.hurt = damp(p.hurt, hurtGoal, 2.5, dt);
    render.setHurt(ghost ? 0 : p.hurt); render.setSuppress(me.dead || ghost || fpv?.flight ? 0 : me.suppress);
    audio.setHurt(phase === 'play' ? hurtGoal * 0.8 : 0);
    render.setFade(fade);

    if (phase === 'title') watched(dt); else if (phase !== 'play') trackPlayer(dt);
    if (!dropping) soldier.group.position.set(me.x, me.y, me.z);
    soldier.group.visible = !render.scoped && !riding && (!dropping || drop.out);
    soldier.update(dt);
    if (!practice.freeze && phase === 'play') { squad.update(dt, me); threats.update(dt, time, me); }
    for (const r of [...rockets]) if ((r.timer -= dt) <= 0) { rockets.splice(rockets.indexOf(r), 1); blast(r.pos, r.kind ?? 'rocket', true); }
    for (const f of [...fuses]) if ((f.timer -= dt) <= 0) {
      fuses.splice(fuses.indexOf(f), 1);
      const { prop } = f;
      props.explode(prop);
      if (prop.type !== 'vehicle' && prop.solid) unblock(prop.solid);
      blast(new THREE.Vector3(prop.x, groundY(prop.x, prop.z) + 0.3, prop.z), prop.type);
    }
    atmosphere.update(dt, time, soldier, phase === 'play', dropping ? 0 : quiet < 8 ? 1 : 0.35);
    covers.update(dt); fx.update(dt); props.update(dt);
    const { x: sx, z: sz } = seat();
    for (const s of spots) {
      const d = Math.hypot(s.x - sx, s.z - sz);
      s.cover.mesh.visible = d < SEEN; s.cover.mesh.castShadow = d < 13; // eriyen siper gölge geçişinde pahalı
    }
    for (const c of fallen) c.s.group.visible = Math.hypot(c.x - sx, c.z - sz) < 30;
    map.update(dt, time, sx, sz, me);
    if (map.world) {
      render.setRegion(map.region); audio.setRegion(map.region);
      squad.retire(me);
    }
    for (let i=fires.length-1;i>=0;i--) if (fires[i].end<=time) fires.splice(i,1);
    updateGloom();
    render.update(dt, time, true);
    audio.setFire(fires.reduce((d, f) => (f.end > time ? Math.min(d, Math.hypot(f.x - me.x, f.z - me.z)) : d), Infinity));
    audio.update(dt); hud.update(dt); updateChart(dt);
  }

  function setPaused(on) {
    if (paused === on || phase !== 'play') return;
    paused = on; audio.pause(on); controls.reset();
  }

  /** Duraklatılmış oyunu bırakıp ana menüye döner; yeni oyun hazır bekler. */
  function home() {
    paused = false; audio.pause(false);
    reset(); phase = 'title'; clock = 0;
  }

  reset();
  bindInput(canvas, controls, {
    onGesture(kind) { audio.unlock(); if (kind === 'mouse' && !document.pointerLockElement) setPaused(false); },
    onLock(locked) { setPaused(!locked); }, // Esc oyunu durdurur
  });
  // Shader'lar siyah ekranda derlenir; fenerli ve fenersiz hâlleri ayrıdır
  // Savaş ortasında ilk kez gelecekler (her siper türü, iki taraf, alev, duman) örnek olarak hazır bulunur, sonra kalkar.
  const samples = new THREE.Group(), under = -60;
  const blocks = ['wood', 'sandbag', 'concrete', 'log', 'metal', 'trunk'].map((material) => covers.add({ x: me.x, y: under, z: me.z, w: 1, h: 1, material, both: true }));
  const crowd = ['enemy', 'ally'].map((side) => createSoldier({ side, seed: 3, groundY: () => under }));
  // Işıksız malzeme fenerin açık olup olmadığını ilk çizimde sabitler: iki hâl için ayrı örnek gerekir.
  const plume = () => { addSmoke(samples, [[0, under, 0, 1, 1, 1]], { value: 0 }); addFlames(samples, [[0, under, 0, 1, 1, 1]], { value: 0 }); };
  scene.add(samples, ...crowd.map((s) => s.group));
  plume(); render.setTorch(eye, look); render.render(); plume(); render.render(); render.setTorch(null); render.render();
  for (const b of blocks) covers.remove(b);
  for (const s of crowd) s.dispose();
  scene.remove(samples); samples.children.forEach((o) => o.geometry.dispose()); // malzeme bırakılmaz: programı da silinirdi
  Promise.all([audio.ready, map.world && query.get('drop') !== '0' ? drop.ready : false, armors[0].ready]).then(([, plane, dressed]) => {
    if (!dressed) for (const t of tanks) { t.park(false); t.placed = t.group.visible = false; t.settle = () => false; } // görünmeyen tank olmaz
    else { render.setTorch(eye, look); render.render(); render.setTorch(null); render.render(); } // shader'ı siyah ekranda derlensin
    flyable = plane;
    if (plane) { drop.show(true, aim.copy(render.camera.position).addScaledVector(render.camera.getWorldDirection(look), 25)); render.render(); drop.show(false); } // shader'ı siyah ekranda derlensin
    phase = 'title'; clock = 0; hud.card(null);
  });

  return {
    update, draw: render.render, resize: render.resize, render, reinforce, covers, props, squad, threats, chart, space, nav, spots, me, controls, audio, fx, practice, weather, blast, hurt, reset, begin, home,
    front: { ...front, available: () => false }, demo() {},
    customize(data) { uniform = appearance(data); soldier.setAppearance(uniform); return saveAppearance(uniform); },
    equip(weapon) {
      if (p.busy > 0 || me.dead) return false;
      if (gear.back.weapon === weapon) gear.swap();
      wield(); showAmmo();
      return true;
    },
    guns: gear.slots.map((s) => s.weapon), setPaused, held: false, event: happen,
    get paused() { return paused; }, get phase() { return phase; }, get player() { return p; }, get clock() { return clock; }, get tempo() { return tempo; },
    tanks, get tank() { return tank; }, get riding() { return riding; }, drop, get dropping() { return dropping; }, get fpv() { return fpv; }, get map() { return map; }, get mood() { return mood; }, get aim() { return aim; }, get soldier() { return soldier; }, get gear() { return gear; },
  };
}
