// Oyunun birleştiği yer: oyuncu, mermiler, patlamalar, dalgalar, ölüm ve yeniden başlama.
import * as THREE from 'three';
import { createRender } from './render.js';
import { createWorld } from './world.js';
import { createForest } from './forest.js';
import { createConvoy } from './convoy.js';
import { createProps } from './props.js';
import { createCovers } from './covers.js';
import { createFx } from './fx.js';
import { createSoldier } from './soldier.js';
import { loadAppearance, saveAppearance, appearance } from './appearance.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createControls, bindInput } from './input.js';
import { createInfantry } from './infantry.js';
import { createAllies } from './allies.js';
import { createAtmosphere } from './atmosphere.js';
import { createFront } from './front.js';
import { createThreats } from './threats.js';
import {
  ALLY, BLIND, ENEMY, OPTICS, PLAYER, SIGHTED, SOLDIERS, START_GUN, SWAP, TIMES, WEAPONS, WEATHERS,
  blastHits, clamp, createBag, createDirector, createLoadout, jamChance, nextCover, parseBest, parseForce, passDistance, recoilImpulse, trace, waveAt,
} from './rules.js';

const COVER_Z = -0.9; // oyuncu siperlerinin düzlemi
const CREST = 0.08; // çömelen miğferin tepesi 1.17 m: sağlam siper onu da örtsün
const BEST = 'kac-metre:en-iyi';
const NEAR = 24; // bu uzaklıktaki düşman siperleri baştan kurulur; gerisi koştukça
const ROCKET_SPEED = 55;
const REACH = 2.4; // yerdeki eşyaya uzanma (m)
// fx: efekt boyu · sound: audio.explosion · size: blastHits ölçeği · covers: [yarıçap, güç] · flash: kandela · burn: yangın süresi
const BLASTS = {
  shell: { fx: 1.7, sound: 1, size: 1.9, covers: [1.7, 9], flash: 600, shake: 1, cause: 'Top mermisi siperini buldu.' },
  bomb: { fx: 0.8, sound: 0.4, size: 1.35, covers: [0.8, 3], flash: 250, shake: 0.7, cause: 'Dron tam üstündeydi.' },
  crash: { fx: 0.35, sound: 0.2, size: 0.5, covers: [0.3, 1], flash: 90, shake: 0.3, cause: 'Düşen dron üstüne geldi.' },
  grenade: { fx: 0.8, sound: 0.45, size: 1.25, covers: [0.8, 3], flash: 250, shake: 0.7, cause: 'El bombası ayağının dibindeydi.' },
  rocket: { fx: 1.1, sound: 0.6, size: 2.1, covers: [1.2, 6], flash: 350, shake: 0.6, cause: 'Kendi roketi çok yakındı.' },
  barrel: { fx: 1.3, sound: 0.7, size: 1.9, covers: [1.2, 5], flash: 420, shake: 0.8, burn: 14, cause: 'Yanındaki varil patladı.' },
  crate: { fx: 1.4, sound: 0.8, size: 2.2, covers: [1.3, 6], flash: 450, shake: 0.9, burn: 6, cause: 'Yanındaki mühimmat patladı.' },
  vehicle: { fx: 1.8, sound: 1, size: 2.6, covers: [1.6, 7], flash: 600, shake: 1, burn: 40, cause: 'Yanındaki araç patladı.' },
};
const MAPS = { trench: createWorld, forest: createForest, convoy: createConvoy }; // kurulması kısa olan önce
const PROP_HP = { barrel: 2, crate: 4, vehicle: 9 };
const { damp, smoothstep } = THREE.MathUtils;
const eye = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3(), spot = new THREE.Vector3();
const from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3(), at = new THREE.Vector3(), end = new THREE.Vector3();
const rnd = Math.random;

const store = {
  read() { try { return parseBest(localStorage.getItem(BEST)); } catch { return 0; } },
  write(n) { try { localStorage.setItem(BEST, String(n)); } catch { /* özel sekmede kayıt yok, oyun sürer */ } },
};

export function createGame(canvas, hudRoot) {
  const render = createRender(canvas), { scene } = render;
  const force = parseForce(location.search, Object.keys(MAPS));
  const first = force.map ?? 'trench';
  const practice = { invincible: false, ammo: false, freeze: false, recoil: 1, dynamic: true };
  const nextMan = createBag(SOLDIERS), nextGun = createBag(Object.keys(WEAPONS).filter((w) => w !== START_GUN));
  let map;
  const groundY = (x, z = 0) => map.groundY(x, z);

  const audio = createAudio(), controls = createControls(), hud = createHud(hudRoot, (name, down) => controls.pad(name, down));
  render.onAim = hud.moveAim;
  const fx = createFx(scene, { groundY, onStone(pos) { if (Math.abs(pos.x-me.x)<14 && rnd()<.38) audio.stone(pos.x-me.x,pos.z); } }), props = createProps(scene, { groundY });
  const covers = createCovers(scene, {
    onChunk(pos, material, count) {
      fx.chunk(pos, material, count);
      if (count > 14) audio.collapse(pos.x - me.x, pos.z);
    },
    onTopple: topple,
  });
  // Oyuncunun öteki modüllere görünen hâli; düşmanın hedef listesinde hep ilk sırada
  const me = { x: 0, y: 0, index: 0, state: 'crouch', suppress: 0, dead: false, hitTest: (a, b) => soldier.hitTest(a, b) }, foes = [me];
  const infantry = createInfantry({ scene, groundY, covers, fx, audio, render, createSoldier, foes, onShot: enemyShot, grenade: { free: () => threats.free, toss: enemyGrenade } });
  const allies = createAllies({ scene, groundY, covers, fx, audio, render, createSoldier, foes, enemies: infantry.list, onShot: allyShot });
  const threats = createThreats({ scene, groundY, fx, audio, render, onBlast: blast });

  const taught = new Set(), rockets = [], fuses = [], fires = [], fallen = [];
  const env = { covers, targets: [], props, groundY };
  let phase = 'loading', paused = false, time = 0, clock = 0, touch = matchMedia('(pointer: coarse)').matches, lesson = null;
  let soldier, man, director, mood, pending = [], p, gear;
  let uniform = loadAppearance();

  /** Eski çatışmadan kalan ceset: önceden düşürülür, oturmuş hâlde durur. */
  function lay(m, c, i) {
    const cos = Math.cos(c.rot), sin = Math.sin(c.rot); // yan çevrilen ceset kendi eğimini okusun
    const s = createSoldier({ side: i % 3 ? 'enemy' : 'player', seed: 40 + i, groundY: (x) => m.groundY(c.x + (x - c.x) * cos, c.z - (x - c.x) * sin) });
    s.group.position.set(c.x, m.groundY(c.x, c.z), c.z);
    s.die();
    if (i % 4 === 1) s.sever(i % 8 === 1 ? 'legR' : 'armL');
    for (let k = 0; k < 260; k++) s.update(1 / 60);
    s.group.rotation.y = c.rot;
    s.group.traverse((o) => { o.castShadow = false; });
    s.group.visible = false;
    scene.add(s.group);
    fallen.push({ s, x: c.x });
  }
  // Diğer haritalar ?map=forest ve ?map=convoy ile açılabilir.
  function weather(time, weather, duration = 0) {
    mood = {time, weather};
    render.setMood(mood,duration); audio.setWeather(weather,duration);
    infantry.setSight(weather === 'fog' ? 26 : 46);
  }
  map = MAPS[first](scene);
  const atmosphere = createAtmosphere({ scene,map,me,audio,fx,render });
  const front = createFront({ me,allies,threats,audio,render,change:weather });
  render.onDistant = (dx,size) => { if (phase === 'play') audio.explosion(dx,size,-130); };
  render.onThunder = () => { if (phase === 'play') audio.thunder(); };
  map.corpseSpots.forEach((c, i) => lay(map, c, i));

  // ---- Yeni el ----
  function reset() {
    front.reset(); atmosphere.clear(); render.clearEffects(); map.clearCraters();
    threats.clear(); infantry.clear(); allies.clear(); fx.clear(); props.clear(); covers.clear(); hud.clear(); controls.reset();
    audio.stopAll();
    rockets.length = fuses.length = fires.length = 0;
    soldier?.dispose();
    map.setVisible(true);
    mood = { time: force.time ?? TIMES[Math.floor(rnd() * TIMES.length)], weather: force.weather ?? WEATHERS[Math.floor(rnd() * WEATHERS.length)] };
    render.setMood(mood); audio.setWeather(mood.weather);

    map.spots = map.coverSpots.map((c) => ({ ...c })).sort((a, b) => a.x - b.x);
    for (const s of map.spots) s.cover = covers.add({ x: s.x, y: groundY(s.x, COVER_Z) - 0.03, z: COVER_Z, w: s.w, h: s.h + CREST, material: s.material, coarse: false });
    for (const c of map.props) props.add(c);
    if (map.id === 'trench') {
      const wreck = props.add({type:'vehicle',x:map.start+9,z:-36,rot:-.42});
      props.explode(wreck);
      fx.burn(at.set(wreck.x,wreck.y+1.05,wreck.z),2.5,Infinity);
      fires.push({x:wreck.x,z:wreck.z,end:Infinity});
    }
    let index = 0;
    map.spots.forEach((s, i) => { if (Math.abs(s.x - map.start) < Math.abs(map.spots[index].x - map.start)) index = i; });
    Object.assign(me, { x: map.spots[index].x, index, state: 'crouch', suppress: 0, dead: false });
    me.y = groundY(me.x);
    pending = map.enemySpots.map((s) => ({ ...s, cover: null }));
    const all = [...pending];
    pending = pending.filter((s) => s.material);
    build(99);
    infantry.setMap(all, mood.weather === 'fog' ? 26 : 46);

    man = nextMan(); gear = createLoadout(); director = createDirector(force.wave);
    soldier = createSoldier({ side: 'player', seed: 7, groundY, appearance: uniform });
    soldier.onBleed = (pos) => fx.drip(pos);
    soldier.group.position.set(me.x, me.y, 0);
    soldier.setFacing(Math.PI / 2, true);
    scene.add(soldier.group);
    p = {
      index, zoom: 1, scope: false, open: 0, mode: 'cover', goal: 0, way: 1, speed: 0, stepped: 0, tired: 0, hits: 0, hurt: 0, stagger: 0,
      cool: 0, streak: 0, bloom: 0, jam: false, busy: 0, busyWith: null, clicked: false,
      yaw: 0, pitch: 0, kickYaw: 0, kickPitch: 0, pose: 0, lean: 0, hole: null, check: 0, blocked: false, onEnemy: false,
      bleed: 0, wrap: 0, cause: '', calm: 0,
    };
    render.setHurt(0); render.setSuppress(0);
    render.setView({ x: me.x, y: me.y, mode: 'cover', yaw: 0, pitch: 0 });
    drop(index, nextGun()); // ilk silah ilk dalgada
    allies.reset(map.spots, me);
    showGuns();
    render.update(5, time); // kamera yerine sıçrar; ekran o sırada siyah
  }

  /** Düşman siperlerini yakından uzağa kurar; oyun sırasında karede en çok bir tane. */
  function build(limit) {
    const reach = NEAR + (limit > 1 ? 0 : 8);
    for (let i = pending.length - 1; i >= 0 && limit > 0; i--) {
      const s = pending[i];
      if (Math.abs(s.x - me.x) > reach) continue;
      s.cover = covers.add({ x: s.x, y: groundY(s.x, s.z) - 0.05, z: s.z, w: s.w, h: s.h, material: s.material, coarse: true });
      pending.splice(i, 1); limit--;
    }
  }

  function begin() {
    // Başlıkta menüye giderken yapılan fare hareketi nişanı kaydırmasın.
    controls.look.yaw = controls.look.pitch = 0;
    phase = 'play'; clock = 0; hud.card(null);
  }

  // ---- Öğretme: her yazı bir kez, yapınca söner ----
  function teach(id, onTouch, onKeys, seconds = 5) {
    if (taught.has(id)) return;
    taught.add(id); lesson = id;
    hud.hint(touch ? onTouch : onKeys, seconds);
  }
  function learned(id) {
    taught.add(id);
    if (lesson === id) { lesson = null; hud.hideHint(); }
  }

  // ---- Mermi ----
  /** Mermiyi yürütür, izini ve sesini bırakır. b vurduğu noktaya çekilir. */
  function fly(a, b, targets, power) {
    env.targets = targets;
    const hit = trace(a, b, env);
    if (hit) b.lerpVectors(a, b, hit.t);
    dir.subVectors(b, a).normalize();
    if (!hit || hit.kind === 'target') return hit;
    const material = hit.kind === 'cover' ? hit.cover.material : hit.kind === 'prop' ? (hit.prop.type === 'crate' ? 'wood' : 'metal') : 'mud';
    fx.impact(b, dir, material);
    audio.impact(material, b.x - me.x, b.z);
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

  const droneTarget = { hitTest: threats.hitTest };
  const targets = [];
  function shootable() {
    targets.length = 0;
    targets.push(droneTarget);
    for (const e of infantry.list) targets.push(e.target);
    return targets;
  }

  /** Ekran ortasının gösterdiği nokta. Işın oyuncunun siperini geçtikten sonra başlar. */
  function findAim() {
    render.aimRay(eye, look);
    from.copy(eye).addScaledVector(look, Math.max(0, (COVER_Z - 0.5 - eye.z) / Math.min(-0.05, look.z)));
    aim.copy(from).addScaledVector(look, 110);
    env.targets = shootable();
    const hit = trace(from, aim, env);
    if (hit) aim.lerpVectors(from, aim, hit.t);
    p.onEnemy = hit?.kind === 'target';
  }

  /** a'dan nişan noktasına giden yolu kendi siperi kapatıyor mu */
  function shut(x, y) {
    from.set(x, y, -0.45);
    const hit = covers.raycast(from, aim);
    return !!hit && hit.cover === map.spots[p.index].cover;
  }

  const aimSpread = (gun) => (p.scope ? gun.scoped ?? gun.spread * SIGHTED.spread : gun.spread) + p.bloom;
  const LEANS = [0, 0.14, -0.14, 0.28, -0.28];
  function findHole() {
    if (gear.gun.weapon === 'launcher') return null; // roket delikten geçmez, siperin üstünden atılır
    for (const lean of LEANS) if (!shut(me.x + lean + 0.12, me.y + 0.86)) return lean;
    return null;
  }

  function shoot(dtShot) {
    const { weapon } = gear.gun, gun = WEAPONS[weapon], blind = me.state === 'blind';
    if (gun.bloom && rnd() < jamChance(p.streak, mood.weather === 'storm')) {
      p.jam = true; audio.jam(); controls.fired();
      teach('jam', 'Tutukluk. Düğmeye bas.', 'Tutukluk. R ile aç.', 4);
      return;
    }
    p.cool = gun.rate + (p.cool >= -dtShot ? p.cool : 0);
    if (!practice.ammo) gear.gun.mag--;
    p.streak++; controls.fired(); learned('fire');
    soldier.muzzle(spot);
    dir.subVectors(aim, spot).normalize();
    fx.muzzle(spot, dir); render.flash(spot, 0xffb460, p.scope ? 2.6 : 8, 0.062);
    render.kick(recoilImpulse(weapon, p.streak) * practice.recoil);
    render.shake(gun.climb * 5 * practice.recoil);
    soldier.kick(); soldier.ejector(at); fx.casing(at, end.set(0.9, 0.7, 0.2));
    audio.shot('player', 0, 0, weapon);
    if (gun.bolt) { soldier.boltCycle(gun.bolt); audio.bolt(); }
    if (weapon !== 'launcher') audio.casing();

    const spread = (blind ? BLIND : aimSpread(gun)) + 0.012 * me.suppress;
    p.bloom = Math.min(0.022, p.bloom + gun.bloom);
    let best = null;
    for (let i = 0; i < (gun.pellets ?? 1); i++) {
      const r = spread * Math.sqrt(rnd()), a = rnd() * Math.PI * 2;
      // Işın siperin arkasından başlar: delik yoksa kendi siperini döver
      from.copy(spot); if (from.z < -0.45) from.addScaledVector(dir, Math.min(0, (-0.45 - from.z) / Math.min(-0.2, dir.z)));
      if (blind) from.copy(spot);
      to.subVectors(aim, from).normalize();
      end.set(to.x + Math.cos(a) * r, to.y + Math.sin(a) * r, to.z).normalize().multiplyScalar(110).add(from);
      const result = weapon === 'launcher' ? launch() : land(gun, blind);
      if (result && (!best || result === 'kill' || (result === 'head' && best === 'hit'))) best = result;
    }
    if (best) hud.hit(best);

    // Tepme bakışı iter; bir kısmı kalır, gerisi geri gelir
    const climb = gun.climb * practice.recoil * (blind ? 1.5 : p.scope ? SIGHTED.climb : 1), side = (rnd() - 0.45) * climb * 0.7;
    p.pitch += climb * 0.35; p.yaw += side * 0.35;
    p.kickPitch += climb * 0.65; p.kickYaw += side * 0.65;
    showGuns();
    if (gear.spent) swap();
  }

  function land(gun, blind) {
    at.copy(end);
    const hit = fly(from, at, shootable(), gun.power);
    if (p.streak % 3 === 1 || !gun.bloom) fx.tracer(spot, at);
    for (const e of infantry.list) { // bastırma: yakından geçen mermi başını eğdirir
      const d = passDistance(from, at, e.x, groundY(e.x, e.z) + 1, e.z);
      if (d < 1.4) infantry.suppress(e, (blind ? 0.3 : 0.22) * (gun.pellets ? 0.3 : gun.power));
    }
    if (hit?.kind !== 'target') return null;
    if (hit.target === droneTarget) {
      fx.impact(at, dir, 'metal'); audio.impact('metal', at.x - me.x, at.z);
      return threats.hit(gun.damage) ? 'kill' : 'hit';
    }
    const { e } = hit.target, head = hit.part === 'head';
    fx.blood(at, dir, head ? 1 : 0.55);
    if (head) audio.headshot(at.x - me.x, at.z); else audio.impact('flesh', at.x - me.x, at.z);
    const result = infantry.hit(e, hit.part, at.copy(dir).multiplyScalar(2.8).setY(0.6), me, gun.damage);
    return result === 'kill' ? 'kill' : head ? 'head' : 'hit';
  }

  function launch() {
    env.targets = shootable();
    const hit = trace(from, end, env);
    if (hit) end.lerpVectors(from, end, hit.t);
    fx.rocket(spot, end);
    rockets.push({ pos: end.clone(), timer: from.distanceTo(end) / ROCKET_SPEED });
    return null;
  }

  // ---- Oyuncuya gelenler ----
  const standing = [];
  function enemyShot(e, a, b) {
    standing.length = 0;
    for (const f of foes) if (!f.dead) standing.push(f);
    const start = at.copy(a), hit = fly(start, b, standing, ENEMY.power);
    e.s.muzzle(from); fx.tracer(from, b);
    if (hit?.kind === 'target' && hit.target !== me) {
      fx.blood(b, dir, 0.7); audio.impact('flesh', b.x - me.x, b.z);
      allies.hit(hit.target, hit.part, at.copy(dir).multiplyScalar(2.4).setY(0.5), me.x);
      return true;
    }
    if (hit?.kind === 'target') {
      const cause = p.mode === 'run' ? 'Siper değiştirirken vuruldu.' : me.state === 'aim' ? 'Ateş ederken vuruldu.' : 'Siperi eridi, mermi delikten geçti.';
      fx.blood(b, dir, 0.8);
      audio.impact('flesh', 0, 0);
      hurt(1, cause, at.copy(dir).multiplyScalar(2.4).setY(0.5));
      return true;
    }
    for (const f of allies.list) if (passDistance(a, b, f.x, f.y + 1.2, 0) < 1.3) allies.suppress(f, 0.16);
    // Yanından geçen mermi duyulur ve bastırır; siperine çarpan daha az
    if (passDistance(a, b, me.x, me.y + (me.state === 'aim' ? 1.5 : 1.1), 0) < 1.3) {
      const over = b.z > COVER_Z + 0.1;
      if (over) audio.flyby(b.x > me.x ? 0.6 : -0.6);
      me.suppress = Math.min(1, me.suppress + (over ? 0.15 : 0.07));
    }
    return false;
  }

  /** Dostun mermisi oyuncunun hedeflerine gider; oyuncuyu ve dostu vurmaz, dron oyuncuya kalır. */
  function allyShot(a, b) {
    const start = at.copy(a), hit = fly(start, b, shootable(), 0.6);
    fx.tracer(a, b);
    for (const e of infantry.list) if (passDistance(a, b, e.x, groundY(e.x, e.z) + 1, e.z) < 1.2) infantry.suppress(e, 0.14);
    if (hit?.kind !== 'target' || hit.target === droneTarget) return;
    fx.blood(b, dir, 0.55); audio.impact('flesh', b.x - me.x, b.z);
    infantry.hit(hit.target.e, hit.part, at.copy(dir).multiplyScalar(2.8).setY(0.6), me, ALLY.damage);
  }

  function enemyGrenade(a) {
    threats.toss(a, me.x + (rnd() - 0.5) * 1.6, -0.35 + rnd() * 0.9, false);
    teach('grenade', 'El bombası. Kaç ya da düğmeyle geri at.', 'El bombası. A ya da D ile kaç, E ile geri at.', 4);
  }

  function hurt(hits, cause, impulse, sever) {
    if (practice.invincible || me.dead || phase !== 'play' || hits <= 0) return;
    render.soil(.94,0,0);
    p.hits += hits; p.cause = cause; p.hurt = 1; p.stagger = Math.max(.35,p.stagger); me.suppress = 1;
    render.shake(0.5);
    if (p.hits >= PLAYER.hits) { die(cause, impulse, sever); return; }
    soldier.flinch(impulse); infantry.lull();
    if (p.bleed <= 0) p.bleed = PLAYER.bleed;
    teach('wrap', 'Kanıyorsun. Sar düğmesini basılı tut.', 'Kanıyorsun. F basılı tut, sar.', 6);
  }

  /** mine: oyuncunun patlaması dostu vurmaz, kendisini vurur. */
  function blast(pos, kind, mine = false, witness = null) {
    const b = BLASTS[kind], { x, y, z } = pos, dx = x - me.x, far = Math.hypot(dx, z);
    // Pozisyon, çağıranın tekrar kullandığı geçici vektör olabilir.
    pos = pos.clone();
    fx.explosion(pos, b.fx);
    if (y-groundY(x,z)<b.fx*.8) {
      atmosphere.hit(pos,b.fx);
      if (b.fx>.5) map.crater(x,z,b.fx);
    }
    if (b.fx > 0.5) fx.smoke(pos, b.fx);
    if (b.burn) { fx.burn(at.set(x, y, z), b.fx, b.burn); fires.push({ x, z, end: time + b.burn }); }
    render.flash(at.set(x, y + 0.6, z), 0xff7a2c, b.flash, 0.6);
    render.shake(b.shake * Math.max(0, 1 - far / 30));
    audio.explosion(dx, b.sound, z);
    const shock = Math.min(1,b.sound * 1.65 * Math.max(0,1-far/(9+10*b.sound)));
    if (shock > .2 && !me.dead) {
      audio.ring(shock);
      me.suppress = Math.min(1,me.suppress+shock);
      if (shock > .42) {
        const reflex = .16+.36*shock;
        soldier.protect(reflex);
        p.stagger = Math.max(p.stagger,reflex+.08);
        render.soil(0,shock * render.climate.wet,shock);
      }
    }

    from.set(x, y + 0.5, z); to.set(me.x, me.y + 0.7, 0);
    const shielded = !!covers.raycast(from, to), px = x, pz = z;
    covers.damage(at.set(x, y + 0.4, z), ...b.covers);
    if (infantry.blast(pos, b.size, me) && phase === 'play') hud.hit('kill');
    const wasAlive = witness && !witness.dead;
    if (!mine) allies.blast(pos, b.size, me.x);
    if (phase === 'play') front.impact(witness,wasAlive);
    for (const prop of props.list) { // zincirleme
      if (prop.dead || prop.lit) continue;
      const d = Math.hypot(prop.x - px, prop.z - pz);
      if (d < b.size * 1.9) light(prop, 0.12 + d * 0.06 + rnd() * 0.12);
    }
    const hits = blastHits(Math.hypot(px - me.x, pz, 0.3), b.size, shielded);
    const push = new THREE.Vector3(me.x - px, 0, -pz).setLength(4); push.y = 3.5;
    hurt(hits, b.cause, push, hits === 3);
  }

  /** Devrilen gövdenin altında kalan ezilir. */
  function topple(cover, x, z, dirX, dirZ, length) {
    const y = groundY(x, z);
    audio.treeFall(x - me.x, z); render.shake(0.5 * Math.max(0, 1 - Math.hypot(x - me.x, z) / 25));
    from.set(x, y + 0.5, z); to.set(x + dirX * length, y + 0.5, z + dirZ * length);
    for (const e of [...infantry.list]) if (passDistance(from, to, e.x, y + 0.5, e.z) < 0.6) infantry.kill(e, at.set(dirX * 2, -1, dirZ * 2));
    allies.blast(at.set(x + dirX * length * 0.6, y, z + dirZ * length * 0.6), 0.5, me.x);
    if (passDistance(from, to, me.x, y + 0.5, 0) < 0.55) hurt(3, 'Ağaç üstüne devrildi.', new THREE.Vector3(dirX * 2, -1, dirZ * 2));
  }

  function die(cause, impulse, sever) {
    me.dead = true; me.state = 'dead'; p.zoom = 1; p.scope = false; controls.closeSight(); phase = 'dead'; clock = 0;
    soldier.die(impulse);
    if (sever) for (const limb of ['legL', 'armR', 'legR']) if (rnd() < 0.55) soldier.sever(limb, impulse);
    hud.clear();
    atmosphere.clear(); audio.stopAll(); audio.bodyfall(0, 0);
    const wave = director.wave, last = store.read(), best = p.training ? last : Math.max(last, wave);
    if (!p.training && wave > last) store.write(wave);
    p.epitaph = [[`${man.name}, ${man.age}. ${man.was}`], [`${wave}. dalgaya kadar dayandı.`], [cause, 'small'], [`En iyi: ${best}. dalga`, 'small']];
  }

  // ---- Oyuncunun yaptıkları ----
  const standingCover = (i) => covers.integrity(map.spots[i].cover);
  function dash(way) {
    const goal = nextCover(map.spots, p.index, way, standingCover, allies.taken);
    if (goal < 0) return;
    p.mode = 'run'; p.way = way; p.index = me.index = goal; p.goal = map.spots[goal].x; p.stepped = me.x;
    p.hole = null; controls.closeSight(); learned('dash');
  }

  function work(name, seconds) { p.busy = seconds; p.busyWith = name; }
  function reload() {
    if (p.busy > 0) return;
    if (p.jam) { work('jam', PLAYER.unjam); soldier.clearJam(PLAYER.unjam); audio.clearJam(); learned('jam'); return; }
    if (!gear.canLoad) return;
    const { reload: seconds } = WEAPONS[gear.gun.weapon];
    work('reload', seconds); soldier.reload(seconds); audio.reload();
  }
  function finish() {
    if (p.busyWith === 'jam') p.jam = false;
    if (p.busyWith === 'reload') gear.load();
    if (p.busyWith === 'swap') wield();
    if (p.busyWith) p.streak = 0;
    p.busyWith = null;
    showGuns();
  }

  /** Yarım kalan şarjör boşa gider; tutukluk ellenmeden silah bırakılamaz. */
  function swap() {
    if (p.busyWith === 'swap' || p.jam || p.wrap || !gear.swap()) return;
    p.streak = 0; p.bloom = 0; controls.closeSight();
    if (p.busyWith === 'reload') wield(); // yarım kalan hareket asker modelinde silahla birlikte sıfırlanır
    else if (!soldier.swapWeapons(SWAP)) wield();
    work('swap', SWAP); audio.swap(); learned('swap'); showGuns();
  }
  /** Modeli envantere eşitler. */
  function wield() {
    soldier.setWeapon(gear.gun.weapon);
    soldier.setBack(gear.back?.weapon ?? null);
  }

  function showGuns() {
    const view = (s) => s && { name: WEAPONS[s.weapon].name + (s.optic ? ` · ${OPTICS[s.optic].tag}` : ''), mag: s.mag, reserve: s.reserve };
    hud.guns(view(gear.gun), view(gear.back), gear.gun.mag <= WEAPONS[gear.gun.weapon].mag * 0.17);
  }

  /** Elinin altındaki en işe yarar şey: mermi, silah; kendi bıraktıkları sonda. */
  function pickupNear() {
    let best = null, rank = Infinity;
    for (const k of props.pickups) {
      const d = Math.abs(k.x - me.x);
      if (d > REACH) continue;
      const r = (k.weapon === 'ammo' ? 0 : 2) + (k.left ? 3 : 0) + d * 0.1;
      if (r < rank) { rank = r; best = k; }
    }
    return best;
  }
  /** Yere bırakılan şey; state: silahın mermisi ve nişangâhı */
  function leave(weapon, x, state) {
    const k = props.drop({ weapon, x, z: 0.1 });
    k.left = true; k.state = state;
  }
  function label(k) {
    if (k.weapon === 'ammo') return 'mermi al';
    const { name } = WEAPONS[gear.gun.weapon];
    const item = WEAPONS[k.weapon].name;
    return gear.back && !gear.slots.some((s) => s.weapon === k.weapon) ? `${item} al, ${name} bırak` : `${item} al`;
  }
  function use() {
    const g = threats.reach(me);
    if (g) { // baktığı yere geri atar
      threats.drop(g); soldier.throwGrenade(0.5);
      const z = clamp(aim.z, -34, -9), k = (z - me.y) / Math.min(-0.1, aim.z);
      from.set(me.x + 0.2, me.y + 1.5, -0.3);
      threats.toss(from, me.x + (aim.x - me.x) * clamp(k, 0, 1.5), z, true);
      learned('grenade');
      return;
    }
    const k = pickupNear();
    if (!k || p.busy > 0 || p.jam) return;
    const { x, weapon, state } = k;
    props.take(k); audio.pickup(); learned('take');
    if (weapon === 'ammo') gear.refill();
    else {
      const { how, dropped } = gear.take(weapon, state);
      if (dropped && dropped.mag + dropped.reserve > 0) leave(dropped.weapon, x, dropped);
      if (how !== 'ammo') { controls.closeSight(); wield(); p.streak = 0; work('swap', how === 'hand' ? SWAP : 0.3); }
      if (how === 'back') teach('swap', 'İkinci silah sırtında. Düğmeyle değiştir.', 'İkinci silah sırtında. 1, 2 ya da tekerlek: değiştir.', 5);
    }
    showGuns();
  }

  function updatePlayer(dt, now) {
    for (const name of controls.events.splice(0)) {
      if (name === 'left') dash(-1);
      else if (name === 'right') dash(1);
      else if (name === 'reload') reload();
      else if (name === 'use') use();
      else if (name === 'swap' || (name === 'slot0' && gear.held) || (name === 'slot1' && !gear.held)) swap();
    }
    // Bakış: parmak düşmanın üstündeyken yavaşlar
    const drag = (touch && p.onEnemy ? 0.55 : 1) / p.zoom;
    p.yaw = clamp(p.yaw + controls.look.yaw * drag, -0.9, 0.9);
    p.pitch = clamp(p.pitch + controls.look.pitch * drag, -0.35, 0.6);
    controls.look.yaw = controls.look.pitch = 0;
    const returnRate = WEAPONS[gear.gun.weapon].recovery;
    p.kickPitch = damp(p.kickPitch, 0, returnRate, dt); p.kickYaw = damp(p.kickYaw, 0, returnRate, dt);
    p.cool -= dt; p.stagger -= dt; p.check -= dt;
    p.bloom = damp(p.bloom, 0, 5, dt);
    if (p.cool < -0.35) p.streak = 0;

    if (p.mode === 'run') {
      p.speed = Math.min(PLAYER.run, p.speed + 16 * dt);
      const d = p.goal - me.x, step = Math.min(Math.abs(d), p.speed * dt);
      me.x += Math.sign(d) * step;
      p.tired = Math.min(1, p.tired + dt * 0.3);
      soldier.setFacing(d >= 0 ? 0 : Math.PI);
      if (Math.abs(me.x - p.stepped) > 1) { p.stepped = me.x; audio.step(); }
      if (Math.abs(p.goal - me.x) < 0.01) { p.mode = 'cover'; p.speed = 0; p.check = 0; audio.step(); soldier.setFacing(Math.PI / 2); }
    } else p.tired = Math.max(0, p.tired - dt * 0.12);
    me.y = groundY(me.x);

    if (p.busy > 0 && (p.busy -= dt) <= 0) finish();
    if (p.busy <= 0 && gear.spent) swap();
    if (!gear.gun.mag && p.busy <= 0 && p.cool <= 0 && !p.jam) reload();

    // Turnike: basılı tutulur, o sırada ateş ve doğrulma yok
    const wrapping = controls.wrap && p.bleed > 0 && p.mode !== 'run' && p.busy <= 0;
    if (wrapping) {
      controls.closeSight();
      if (!p.wrap) { soldier.tourniquet(PLAYER.wrap); audio.tourniquet(); }
      p.wrap += dt;
      if (p.wrap >= PLAYER.wrap) { p.bleed = 0; p.wrap = 0; learned('wrap'); }
    } else if (p.wrap) { p.wrap = 0; soldier.cancel(); }
    if (p.bleed > 0) {
      if (!wrapping) p.bleed -= dt;
      if (rnd() < dt * 5) { at.set(me.x + (rnd() - 0.5) * 0.3, me.y + 0.7, 0.1); fx.drip(at); }
      if (p.bleed <= 0) { die('Kanaması durmadı.', null); return; }
    }

    // Duruş
    const free = p.mode !== 'run' && !wrapping && p.stagger <= 0;
    const trigger = controls.fire(now), loaded = gear.gun.mag > 0 && !p.jam && p.busy <= 0;
    if (!trigger) p.clicked = false;
    else if (!loaded && p.busy <= 0 && !p.clicked && p.mode !== 'run') { p.clicked = true; audio.empty(); }
    let state = p.mode === 'run' ? 'run' : 'crouch';
    if (free && controls.stand) { state = 'aim'; learned('stand'); }
    if (state === 'crouch') {
      if (p.check <= 0) { findAim(); p.check = 0.12; p.hole = findHole(); }
      if (free && trigger && loaded) state = p.hole === null ? 'blind' : 'crouchAim';
      else if (free && loaded && p.cool > -0.25 && (me.state === 'blind' || me.state === 'crouchAim')) state = me.state; // seri arasında silah inmesin
    }
    const gun = WEAPONS[gear.gun.weapon];
    const optic = OPTICS[gear.sight];
    p.open = state === 'aim' && p.busy <= 0 && controls.sighted(now) ? p.open + dt : 0;
    p.scope = p.open > optic.open;
    p.zoom = p.scope ? optic.zoom : 1;
    if (p.scope) learned('sight');
    p.lean = damp(p.lean, state === 'crouchAim' ? p.hole ?? p.lean : 0, 12, dt);
    if (state !== me.state) { p.pose = 0; soldier.setState(state); }
    me.state = state;
    trackPlayer(dt);
    findAim();
    if (state === 'aim' || state === 'blind' || state === 'crouchAim') {
      p.pose += dt;
      soldier.aimAt(aim);
      if (p.pose < 0.3) p.blocked = false; // silah kalkana dek namlu siperin altındadır
      else { soldier.muzzle(spot); p.blocked = state === 'aim' && shut(spot.x, spot.y); }
      // Roket kendi siperine dayalıyken ateşlenmez; uyarı ekranda
      if (trigger && loaded && !(p.blocked && gear.gun.weapon === 'launcher') && p.cool <= 0 && p.pose >= (gun.pellets || gun.bloom ? PLAYER.raise : 0.35)) shoot(p.streak ? dt : 0);
    } else { p.pose = 0; p.blocked = false; }
    if (me.dead) return;

    me.suppress = Math.max(0, me.suppress - dt * (state === 'aim' || state === 'run' ? 0.12 : 0.34));
    const holeSight = state === 'crouchAim' || (state === 'crouch' && p.hole !== null && standingCover(p.index) > 0.05);
    hud.cross(state === 'aim' || (holeSight && !wrapping), aimSpread(gun) + 0.012 * me.suppress, p.blocked, innerHeight * .5 / Math.tan(render.camera.fov * Math.PI / 360), p.scope);
    hud.wrap(p.bleed > 0 ? p.bleed / PLAYER.bleed : null, p.wrap / PLAYER.wrap);
    const nade = threats.reach(me), pick = pickupNear();
    hud.pads(touch, { reload: p.jam ? 'Tutukluk' : gear.canLoad && gear.gun.mag < gun.mag * 0.4 && p.busy <= 0 ? 'Şarjör' : '', wrap: p.bleed > 0 ? 'Sar' : '', use: nade ? 'Geri at' : pick ? 'Al' : '', swap: gear.back ? 'Değiştir' : '', sight: 'Nişangâh' });
    if (pick && !nade && state !== 'aim') { const line = label(pick); at.set(pick.x, pick.y + 0.55, pick.z).project(render.camera); hud.offer(touch ? line[0].toLocaleUpperCase('tr') + line.slice(1) : `E: ${line}`, at.x / 2 + 0.5, 0.5 - at.y / 2); }
    else hud.offer('');
  }

  // ---- Tempo ----
  function drop(i, weapon) {
    const s = map.spots[clamp(i, 0, map.spots.length - 1)], way = rnd() < 0.5 ? -1 : 1;
    // Siperin yanlarındaki ilk boş yer; üst üste binen eşya seçilemez
    const at = [way, -way, way * 1.7, -way * 1.7].map((k) => s.x + k * (s.w / 2 + 0.3)).find((x) => props.pickups.every((k) => Math.abs(k.x - x) > 0.7)) ?? s.x;
    props.drop({ weapon, x: at, z: 0.1 });
  }
  function supply(n) {
    // Mermi hep yakında; silah iki dalgada bir, komşu siperin yanında
    while (props.pickups.length > 7) props.take(props.pickups[0]);
    drop(p.index + (gear.gun.reserve < WEAPONS[gear.gun.weapon].pack * 0.7 || rnd() < 0.5 ? 0 : rnd() < 0.5 ? 1 : -1), 'ammo');
    if (n % 2 === 0) drop(p.index + (rnd() < 0.5 ? 1 : -1), nextGun());
  }

  function happen(event) {
    if (event.type === 'wave') {
      infantry.begin({ ...waveAt(event.n), first: event.n === force.wave });
      allies.wave(event.n, me);
      hud.wave(`${event.n}. dalga`);
      if (mood.time === 'night' && !front.previewing) { render.flare(me.x + (rnd() - 0.5) * 10); audio.flare(6, 20); }
      if (event.n === force.wave && !front.previewing) teach('stand', 'Sağ yarıyı basılı tut: doğrul, sürükle: nişan al. Sol yarı: ateş.', 'Sağ tuş basılı: doğrul. Sol tuş: ateş. Bırak: siperlen.', 8);
    }
    if (event.type === 'calm') { p.calm = 5; supply(event.n); }
    if (event.type === 'drone') { threats.sendDrone(me); teach('drone', 'Dron. Vur ya da üstüne gelince kaç.', 'Dron. Vur ya da üstüne gelince kaç.', 5); }
    if (event.type === 'shell') {
      threats.shell(me.x + event.off * (rnd() < 0.5 ? -1 : 1), me);
      teach('dash', 'Yerini buldular. Solda yana kaydır: siper değiştir.', 'Yerini buldular. A ya da D: siper değiştir.', 5);
    }
  }

  function updatePlay(dt, now) {
    if (practice.invincible || practice.freeze || practice.ammo || practice.recoil !== 1) p.training = true;
    updatePlayer(dt, now);
    if (phase !== 'play') return;
    if (practice.freeze) { build(1); return; }
    p.calm -= dt;
    const event = director.update(dt, { cover: p.index, cleared: infantry.cleared });
    if (event) happen(event);
    if (standingCover(p.index) < 0.55 && p.mode !== 'run') teach('melt', 'Siperin eriyor. Solda yana kaydır: yenisine koş.', 'Siperin eriyor. A ya da D: yenisine koş.', 5);
    front.update(dt,mood,practice.dynamic);
    audio.breath(Math.min(1, 0.15 + p.tired * 0.35 + me.suppress * 0.35 + p.hits * 0.2 + (p.bleed > 0 ? 0.15 : 0)));
    threats.warn((x, y, z, urgency) => { at.set(x, y, z).project(render.camera); hud.mark(at.x / 2 + 0.5, 0.5 - at.y / 2, urgency); });
    build(1);
  }

  // Fare hareketi ve nişan ışını, ateşten önce aynı karede güncellenir.
  function trackPlayer(dt) {
    const sway = phase === 'play' ? (p.scope ? 0 : 0.0015) + 0.009 * me.suppress + 0.004 * p.tired + 0.002 * p.hits : 0;
    render.setView({
      x: me.x, y: me.y, weapon: gear.gun.weapon, zoom: p.zoom, optic: gear.sight,
      mode: me.dead ? 'dead' : me.state === 'aim' ? (p.scope ? 'scope' : 'aim') : me.state === 'run' ? 'run' : 'cover',
      yaw: p.yaw + p.kickYaw + Math.sin(time * 1.9) * sway / p.zoom,
      pitch: p.pitch + p.kickPitch + Math.sin(time * 2.7 + 1) * sway / p.zoom,
    });
    const adjusting = phase === 'play' && (me.state === 'aim' || me.state === 'crouch') && clock > dt;
    const range = adjusting ? render.camera.position.distanceTo(aim) : 0;
    const correction = render.track(dt, time, range);
    p.yaw = clamp(p.yaw + correction.x, -.9, .9);
    p.pitch = clamp(p.pitch + correction.y, -.35, .6);
  }

  // ---- Akış ----
  function update(dt) {
    if (paused) { controls.events.length = 0; return; }
    time += dt; clock += dt;
    const now = performance.now() / 1000;
    let fade = 1, hurtGoal = 0;
    if (phase === 'title' || phase === 'loading') {
      if (phase === 'title') fade = 1 - smoothstep(clock, 0, .55);
      if (controls.events.splice(0).includes('tap') && phase === 'title') begin();
    } else if (phase === 'play') {
      fade = 0;
      updatePlay(dt, now);
      hurtGoal = Math.max([0, 0.38, 0.7, 1][Math.min(3, p.hits)], p.bleed > 0 ? 0.5 + 0.4 * (1 - p.bleed / PLAYER.bleed) : 0);
    } else if (phase === 'dead') {
      fade = 0.82 * smoothstep(clock, 0.5, 2.4); hurtGoal = 0.8 * (1 - smoothstep(clock, 0.6, 2));
      if (clock >= 0.9 && clock - dt < 0.9) hud.card([...p.epitaph, [touch ? 'Dokun, yeniden dene' : 'Tıkla, yeniden dene', 'small']]);
      if (controls.events.splice(0).includes('tap') && clock > 1.1) { reset(); begin(); return; }
    }

    p.hurt = damp(p.hurt, hurtGoal, 2.5, dt);
    render.setHurt(p.hurt); render.setSuppress(me.dead ? 0 : me.suppress);
    audio.setHurt(phase === 'play' ? hurtGoal * 0.8 : 0);
    render.setFade(fade);

    if (phase !== 'play') trackPlayer(dt);
    soldier.group.position.set(me.x + p.lean, me.y, 0);
    soldier.group.visible = !render.scoped;
    soldier.update(dt);
    if ((!practice.freeze && phase === 'play') || phase === 'dead') { infantry.update(dt, me); allies.update(dt, me); threats.update(dt, time, me); }
    for (const r of [...rockets]) if ((r.timer -= dt) <= 0) { rockets.splice(rockets.indexOf(r), 1); blast(r.pos, 'rocket', true); }
    for (const f of [...fuses]) if ((f.timer -= dt) <= 0) {
      fuses.splice(fuses.indexOf(f), 1);
      const { prop } = f;
      props.explode(prop);
      blast(new THREE.Vector3(prop.x, groundY(prop.x, prop.z) + 0.3, prop.z), prop.type);
    }
    atmosphere.update(dt,time,soldier,phase==='play');
    covers.update(dt); fx.update(dt); props.update(dt);
    for (const c of fallen) c.s.group.visible = Math.abs(c.x - me.x) < 20;
    map.update(dt, time, me.x);
    render.update(dt, time, true);
    audio.setFire(fires.reduce((d, f) => (f.end > time ? Math.min(d, Math.hypot(f.x - me.x, f.z)) : d), Infinity));
    audio.update(dt);
    hud.update(dt);
  }

  function setPaused(on) {
    if (paused === on || phase !== 'play') return;
    paused = on; audio.pause(on); controls.reset();
    hud.card(on ? [['Durdu'], ['Tıkla, devam et', 'small']] : null);
  }

  reset();
  bindInput(canvas, controls, {
    onGesture(kind) { touch = kind === 'touch'; audio.unlock(); if (kind === 'mouse' && !document.pointerLockElement) setPaused(false); },
    onLock(locked) { setPaused(!locked); }, // Esc oyunu durdurur
  });
  render.render(); // shader'lar siyah ekranda derlenir
  audio.ready.then(() => { phase = 'title'; clock = 0; hud.card(null); });

  return {
    update, draw: render.render, resize: render.resize, render, covers, props, infantry, allies, threats, me, controls, audio, fx, maps: [map],
    practice,
    customize(data) {
      uniform = appearance(data);
      soldier.setAppearance(uniform);
      return saveAppearance(uniform);
    },
    equip(weapon, optic) {
      if (p.busy > 0 || me.dead || !WEAPONS[weapon]) return false;
      if (optic && optic !== 'reddot') return false;
      if (gear.back?.weapon === weapon) gear.swap();
      if (gear.gun.weapon !== weapon) {
        const gun = WEAPONS[weapon];
        Object.assign(gear.gun, {weapon, mag: gun.mag, reserve: gun.reserve});
        p.jam = false; p.bloom = p.streak = p.cool = 0;
      }
      p.training = true;
      wield(); showGuns();
      if (p.scope) {
        p.zoom = OPTICS[gear.sight].zoom;
        trackPlayer(0);
      }
      return true;
    },
    weather, front,
    demo() {
      if (!front.available() || me.dead) return;
      audio.unlock();
      if (phase === 'title') begin();
      practice.freeze = false; p.training = true;
      weather('night','storm');
      const side = front.demo();
      // Denemede iki mevzi de kadraja girer. Fare ve hareket serbest kalır.
      p.yaw = .85 * side; p.pitch = -.17;
      hud.hideHint();
    },
    get paused() { return paused; }, setPaused,
    held: false,
    get phase() { return phase; }, get player() { return p; }, get clock() { return clock; }, get director() { return director; },
    get map() { return map; }, get mood() { return mood; }, get man() { return man; }, get aim() { return aim; }, get soldier() { return soldier; },
    get gear() { return gear; }, pickupNear,
    event: happen, hurt, blast, reset, begin,
  };
}
