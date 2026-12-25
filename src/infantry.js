// Piyade: derinlikteki siperlerden atar, biri bastırırken öteki yaklaşır, yakına gelen bomba atar.
import * as THREE from 'three';
import { ENEMY, aimError, pickFoe, range, wound } from './rules.js';
import { discharge } from './gunner.js';

const BACK = 0.75; // siperinin arkasında durduğu uzaklık
const SPAWN_Z = -54; // sisin içinde belirir
const KEEP = 8; // yerde kalan ceset
const SIDE = 0.7; // yana açılma / derinlik: bundan yandan atılan mermi siperin yanından dolaşır, oyuncu nedenini göremez
const from = new THREE.Vector3(), to = new THREE.Vector3(), at = new THREE.Vector3();
const rnd = Math.random;

/** foes: hedefler, ilki oyuncu; her biri { x, y, state, dead } · onShot(e, from, to) → vurdu mu · grenade: { free(), toss(from) } */
export function createInfantry({ scene, groundY, covers, fx, audio, render, createSoldier, foes, onShot, grenade }) {
  const list = [], dead = [], gear = { fx, render, audio }, choice = [];
  let spots = [], wave = null, left = 0, timer = 0, seed = 100, sight = 45;

  /** enemySpots; siperleri game.js kurar ve spot.cover'a yazar. */
  function setMap(list_, sight_) { spots = list_; sight = sight_; for (const s of spots) s.user = null; }

  function begin(row) { wave = row; left += row.count; timer = 0; }

  const standing = (e) => e.phase !== 'crawl';
  const sound = (s) => !s.material || (s.cover && covers.integrity(s.cover) > 0.3);
  const firing = (e) => e.phase === 'ready' || e.phase === 'burst' || e.phase === 'gap';
  const shooters = () => list.reduce((n, e) => n + firing(e), 0);
  /** İnce gövdenin arkasından yana çıkar, siperin arkasında doğrulur, kraterde yatar. */
  const thin = (s) => s.material === 'trunk' || s.w < 0.8;

  function claim(e, spot) {
    if (e.spot) e.spot.user = null;
    e.spot = spot; spot.user = e;
    e.way = rnd() < 0.5 ? -1 : 1;
    e.gx = spot.x; e.gz = spot.z - (spot.material ? BACK : 0);
  }

  /** Öne doğru en uygun boş yer; first: sahaya girerken uzak sıra. */
  function pick(e, player, first) {
    let best = null, score = Infinity;
    for (const s of spots) {
      if (s.user || !sound(s) || -s.z > sight) continue;
      const aside = Math.abs(s.x - player.x), ahead = s.z - e.z;
      if (aside > Math.min(13, -s.z * SIDE)) continue;
      if (first ? s.z > -Math.min(24, sight - 9) : ahead < 3 || ahead > 17) continue;
      const cost = aside * 0.5 + Math.abs(s.x - e.x) * 0.6 + (first ? -s.z * 0.15 : ahead * 0.3) + rnd() * 5;
      if (cost < score) { score = cost; best = s; }
    }
    return best;
  }

  function spawn(player, ready) {
    const s = createSoldier({ side: 'enemy', seed: seed++, groundY });
    const e = {
      s, x: player.x + (rnd() - 0.5) * 18, z: SPAWN_Z, gx: 0, gz: 0, spot: null, way: 1, hp: 1, limbs: {}, phase: 'move', timer: 0,
      shots: 0, bursts: 0, mag: 30, err: 0, seen: 0, speed: 0, sup: 0, wait: 0, nade: 2.5, cry: 0, tossed: false,
      target: null, foe: foes[0],
    };
    e.target = { e, hitTest: s.hitTest };
    const spot = pick(e, player, true);
    if (!spot) { s.dispose(); return false; }
    claim(e, spot);
    if (ready) { e.x = e.gx; e.z = e.gz; hide(e); e.timer = 0.9 + rnd() * 0.8; } // ilk dalga yerinde bekliyordur: ilk mermi gecikmez
    else { e.x = spot.x + (rnd() - 0.5) * 6; s.setState('run'); }
    s.onBleed = (pos) => fx.drip(pos);
    s.group.position.set(e.x, groundY(e.x, e.z), e.z);
    s.setFacing(-Math.PI / 2, true);
    scene.add(s.group);
    list.push(e);
    return true;
  }

  const low = (e) => !e.spot.material || (e.spot.cover && covers.integrity(e.spot.cover) < 0.35);

  function hide(e, extra = 0) {
    e.phase = 'hide'; e.timer = range(ENEMY.hide) + extra;
    if (e.mag < 6) { e.mag = 30; e.s.reload(2.6); e.timer = Math.max(e.timer, 2.8); }
    e.s.setState(low(e) ? 'prone' : 'crouch');
  }

  const hidden = (foe) => foe.state !== 'aim' && foe.state !== 'run';
  const burst = (e) => Math.round(range(hidden(e.foe) ? ENEMY.press : ENEMY.burst));
  const wide = (e, foe) => Math.abs(e.x - foe.x) > -e.z * SIDE;

  /** Önündekilerden birini seçer; hedef değişince nişanı sıfırdan başlar. */
  function mark(e) {
    choice.length = 0;
    for (const f of foes) if (f === foes[0] || (!f.dead && f.state !== 'run' && !wide(e, f))) choice.push(f);
    const foe = pickFoe(choice, list.reduce((n, o) => n + (o !== e && firing(o) && o.foe === foes[0]), 0));
    if (foe !== e.foe) { e.foe = foe; e.seen = 0; }
  }

  function aim(e) {
    const foe = e.foe;
    at.set(foe.x, foe.y + (foe.state === 'aim' ? 1.4 : foe.state === 'run' ? 1.05 : 0.7), 0);
    e.s.aimAt(at);
    return at;
  }

  function shoot(e, player) {
    const { foe } = e;
    let ex, ey;
    if (hidden(foe)) { // göremediğine siperin gövdesine yayarak atar
      ex = (rnd() - 0.5) * 1.3; ey = (rnd() - 0.45) * 0.8;
    } else {
      const fresh = e.seen <= 0;
      e.err = aimError(e.err, { fresh, distance: -e.z, miss: wave.miss, suppressed: e.sup });
      if (fresh) e.angle = rnd() < 0.7 ? rnd() * Math.PI : -rnd() * Math.PI; // çoğu üstten geçer
      const r = foe.state === 'run' ? Math.max(0.6, e.err) : e.err;
      ex = Math.cos(e.angle) * r + (rnd() - 0.5) * 0.14; ey = Math.sin(e.angle) * r + (rnd() - 0.5) * 0.14;
      e.seen = 1.3;
    }
    to.copy(aim(e)); to.x += ex; to.y += ey;
    e.shots--; e.mag--;
    discharge(gear, e.s, e.spot.material ? e.spot.z : null, e.x - player.x, e.z, from, to);
    return onShot(e, from, to);
  }

  function kill(e, impulse) {
    const i = list.indexOf(e);
    if (i < 0) return;
    list.splice(i, 1); dead.push(e);
    if (e.spot) e.spot.user = null;
    e.s.die(impulse); e.age = 0;
    if (dead.length > KEEP) dead.shift().s.dispose();
  }

  function crawl(e) {
    if (e.spot) { e.spot.user = null; }
    e.phase = 'crawl'; e.timer = range([7, 13]); e.cry = 0.4;
    e.s.setState('crawl');
  }

  /** Oyuncunun mermisi. Dönüş: 'hit' | 'kill' */
  function hit(e, part, impulse, player, damage) {
    const w = wound(e, part, damage);
    if (w.sever) { e.s.sever(part, impulse); audio.scream(e.x - player.x, e.z); }
    if (w.state === 'dead') { kill(e, impulse); audio.bodyfall(e.x - player.x, e.z); return 'kill'; }
    if (e.phase === 'crawl') return 'hit';
    if (w.state === 'crawl') { crawl(e); return 'kill'; }
    e.s.flinch(impulse);
    if (e.phase !== 'move') hide(e, 0.6);
    return 'hit';
  }

  /** Yakından geçen mermi: başını kaldıramaz. */
  function suppress(e, amount) {
    e.sup = Math.min(1.3, e.sup + amount);
    if (e.sup > 0.8 && firing(e)) hide(e, 0.5);
  }

  /** Vurulan oyuncuya nefes: ateş kesilir, turnikeye vakit kalır. */
  function lull() {
    for (const e of list) {
      if (firing(e)) hide(e, 2);
      else if (e.phase === 'hide') e.timer = Math.max(e.timer, 2.8 + rnd());
    }
  }

  /** Yakındakiler ölür, uzuv kopar; cesetler de savrulur. Dönüş: ölen sayısı */
  function blast(pos, size, player) {
    let n = 0;
    for (const e of [...list, ...dead]) {
      const dx = e.x - pos.x, dz = e.z - pos.z, d = Math.hypot(dx, dz, 0.4) / size;
      if (d > 2.6) continue;
      const alive = list.includes(e), k = 5 / Math.max(0.6, d) / Math.max(0.4, Math.hypot(dx, dz));
      const push = new THREE.Vector3(dx * k, 4 / Math.max(0.7, d), dz * k);
      if (d < 1.1) for (const limb of ['legL', 'legR', 'armL', 'armR']) if (rnd() < 0.45) e.s.sever(limb, push);
      if (!alive) { e.s.die(push); e.age = 0; }
      else if (d < 1.6) { kill(e, push); audio.bodyfall(e.x - player.x, e.z); n++; }
      else if (d < 2.1 && standing(e)) { crawl(e); n++; }
      else e.sup = 1.3;
    }
    return n;
  }

  function walk(e, dt, gx, gz, speed) {
    const dx = gx - e.x, dz = gz - e.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    e.speed += (speed - e.speed) * Math.min(1, dt * 6);
    const k = Math.min(1, e.speed * dt / d);
    e.x += dx * k; e.z += dz * k;
    e.s.setFacing(Math.atan2(-dz, dx));
    return k >= 1;
  }

  function decide(e, player) {
    if (e.sup > 0.6) { e.timer = 0.4; return; }
    const close = e.z > ENEMY.near;
    if (close && wave.bomb && e.nade <= 0 && grenade.free()) {
      e.phase = 'throw'; e.timer = 0; e.tossed = false; e.nade = range([9, 13]);
      e.foe = player; e.s.setState('crouch'); aim(e); e.s.throwGrenade(1.1);
      return;
    }
    // İlerleme: arkadaşı bastırırken ya da oyuncu başını kaldıramazken
    const covered = player.suppress > 0.45 || list.some((o) => o !== e && firing(o));
    const far = wide(e, player), stale = far || Math.abs(e.x - player.x) > 14 || low(e);
    if ((e.wait <= 0 || far) && (covered || stale || e.wait < -4)) {
      const spot = pick(e, player, false) ?? (stale ? pick(e, player, true) : null);
      if (spot) { claim(e, spot); e.phase = 'move'; e.speed = 0; e.s.setState('run'); return; }
      e.wait = 2;
    }
    if (far || shooters() >= wave.shooters) { e.timer = 0.35; return; }
    mark(e);
    e.phase = 'ready'; e.timer = wave.ready;
    e.s.setState(low(e) ? 'prone' : 'aim');
  }

  function think(e, dt, player) {
    e.timer -= dt; e.seen -= dt; e.wait -= dt; e.nade -= dt;
    e.sup = Math.max(0, e.sup - dt * 0.35);
    // İnce gövdenin arkasında yana kayarak çıkar
    if (firing(e) && thin(e.spot) && e.spot.material) e.x = THREE.MathUtils.damp(e.x, e.gx + e.way * 0.55, 9, dt);
    else if (e.phase === 'hide') e.x = THREE.MathUtils.damp(e.x, e.gx, 9, dt);
    switch (e.phase) {
      case 'move':
        if (walk(e, dt, e.gx, e.gz, ENEMY.run)) { hide(e, -0.9); e.wait = wave.advance * (0.7 + rnd() * 0.6); }
        break;
      case 'hide':
        aim(e);
        if (e.timer <= 0) decide(e, player);
        break;
      case 'ready':
        aim(e);
        if (e.timer <= 0) { e.phase = 'burst'; e.shots = burst(e); e.bursts = rnd() < 0.55 ? 2 : 1; }
        break;
      case 'burst':
        aim(e);
        if (e.timer > 0) break;
        e.timer = ENEMY.rate;
        if (shoot(e, player)) { hide(e, 1.6); break; } // vurduğunu gören ateşi keser
        if (e.shots > 0 && e.mag > 0 && !e.foe.dead) break;
        if (--e.bursts > 0 && e.mag > 5) { e.phase = 'gap'; e.timer = range([0.4, 0.7]); } else hide(e);
        break;
      case 'gap':
        aim(e);
        if (e.timer <= 0) { e.phase = 'burst'; e.shots = burst(e); }
        break;
      case 'throw':
        aim(e);
        if (!e.tossed && e.timer < -0.6) { e.tossed = true; grenade.toss(from.set(e.x, groundY(e.x, e.z) + 1.75, e.z)); }
        if (e.timer < -1.1) hide(e);
        break;
      case 'crawl':
        walk(e, dt, e.x, e.z - 5, 0.22);
        if ((e.cry -= dt) <= 0) { audio.groan(e.x - player.x, e.z); e.cry = range([4, 7]); }
        if (e.timer <= 0) kill(e, null);
        break;
    }
  }

  function update(dt, player) {
    timer -= dt;
    if (left > 0 && timer <= 0 && list.filter(standing).length < wave.alive) {
      const opening = wave.first && left > wave.count - 2;
      if (spawn(player, opening)) left--;
      timer = opening ? 0.1 : range([0.8, 2.2]);
    }
    for (const e of [...list]) {
      if (!player.dead || e.phase === 'crawl' || e.phase === 'move') think(e, dt, player);
      else if (e.phase !== 'hide') hide(e, 9);
      e.s.group.position.set(e.x, groundY(e.x, e.z), e.z);
      e.s.update(dt);
    }
    for (const e of dead) { e.age += dt; if (e.age < 9) e.s.update(dt); }
  }

  function clear() {
    for (const e of [...list, ...dead]) e.s.dispose();
    list.length = dead.length = 0; left = 0; wave = null;
    for (const s of spots) s.user = null;
  }

  return {
    list, dead, setMap, setSight(distance) { sight = distance; }, begin, update, hit, suppress, lull, blast, kill, clear,
    get left() { return left; },
    get cleared() { return left <= 0 && !list.some(standing); },
  };
}
