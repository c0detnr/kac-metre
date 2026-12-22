// Piyade: siperden sipere ilerler, hazırlanır, seri atar, saklanır. Bağımlılıklar oyundan gelir.
import * as THREE from 'three';
import { ENEMY, aimError, range, wound } from './rules.js';

const STAND = 0.75; // siperin kenarından duruş uzaklığı; oyuncununkiyle aynı
const SLOT = 1.15; // aynı siperdeki ikinci askerin geride durduğu yer
const CENTER = { aim: 1.12, crouch: 0.66, run: 1.05, prone: 0.24, crawl: 0.2, dead: 0.15 }; // nişan alınan gövde yüksekliği
const from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3(), at = new THREE.Vector3();
const LEFT = new THREE.Vector3(-1, 0, 0);

/** Siperin yanından geçerken z'de dolanma. */
export function lane(x, covers) {
  let z = 0;
  for (const c of covers) z = Math.max(z, 1 - THREE.MathUtils.smoothstep(Math.abs(x - c.x), c.w / 2 + 0.25, c.w / 2 + 0.95));
  return z * 0.75;
}

export function createInfantry({ scene, world, covers, fx, audio, render, createSoldier, onShot }) {
  const list = [], dead = [];
  let seed = 100, maxShooters = 2;

  /** player: { x, index, state, edge } · edge: görünen alanın sağ kenarı */
  function spawn(count, player, shooters = 2) {
    maxShooters = shooters;
    const far = covers.list[player.index + 2], near = covers.list[player.index + 1];
    let x = Math.max(player.edge + 2, (far ?? near)?.x ?? player.x + 18);
    for (let k = 0; k < count; k++, x += range([1.8, 3.2])) {
      const s = createSoldier({ side: 'enemy', seed: seed++, groundY: world.groundY });
      s.group.position.set(x, world.groundY(x), 0);
      s.setState('run');
      s.onBleed = (pos) => fx.drip(pos);
      scene.add(s.group);
      list.push({ s, x, side: k % 2 ? -0.45 : -0.05, hp: 1, limbs: {}, phase: 'wait', timer: k * range([1.2, 2.4]), cover: null, slot: 0, shots: 0, mag: 30, err: 0, seen: 0, speed: 0, step: 0, open: false });
    }
  }

  const standing = (e) => e.phase !== 'crawl';
  const shooters = () => list.reduce((n, e) => n + (e.phase === 'ready' || e.phase === 'burst' || e.phase === 'gap'), 0);
  const postX = (cover, slot) => cover.x + cover.w / 2 + STAND + slot * SLOT;

  // Oyuncunun önündeki sipere, orası doluysa bir arkasına
  function choosePost(e, player) {
    for (let i = Math.max(0, player.index + 1); i <= player.index + 2; i++) {
      const cover = covers.list[i];
      if (!cover) break;
      for (let slot = 0; slot < 2; slot++) {
        if (postX(cover, slot) > e.x + 0.4 || list.some((o) => o !== e && o.cover === cover && o.slot === slot && standing(o))) continue;
        e.cover = cover; e.slot = slot;
        return postX(cover, slot);
      }
    }
    e.cover = null; // siper yok: açıkta yere yatar
    return Math.min(e.x, player.edge - 1.5 - Math.random());
  }

  function hide(e, extra = 0) {
    e.phase = 'hide'; e.timer = range(ENEMY.hide) + extra;
    if (e.mag < 6) { e.mag = 30; e.s.reload(2.6); e.timer = Math.max(e.timer, 3); }
    e.s.setState(e.open ? 'prone' : 'crouch');
  }

  const burst = (player) => Math.round(range(player.state === 'crouch' || player.state === 'prone' ? ENEMY.press : ENEMY.burst));

  function target(e, player) {
    at.set(player.x, world.groundY(player.x) + (CENTER[player.state] ?? 0.66), 0);
    return at;
  }

  function shoot(e, player) {
    const exposed = player.state === 'aim' || player.state === 'run';
    if (exposed) {
      e.err = aimError(e.err, { fresh: e.seen <= 0, distance: Math.abs(e.x - player.x) });
      if (player.state === 'run') e.err = Math.sign(e.err) * Math.max(0.35, Math.abs(e.err));
      e.seen = 1.2;
    } else e.err = (Math.random() - 0.45) * 0.75; // göremediğine siperin gövdesine yayarak atar
    e.s.muzzle(from); from.z = 0;
    to.copy(target(e, player)); to.y += e.err + (Math.random() - 0.5) * 0.12;
    dir.subVectors(to, from).normalize();
    to.copy(from).addScaledVector(dir, 60);
    // Kendi siperini dövmez: namlunun önü kapalıysa biraz yukarı atar
    for (let k = 0; k < 8 && e.cover && covers.raycast(from, to)?.cover === e.cover; k++) {
      dir.y += 0.012; to.copy(from).addScaledVector(dir.normalize(), 60);
    }
    e.s.kick(); e.shots--; e.mag--;
    fx.muzzle(from, dir);
    e.s.ejector(at); fx.casing(at, LEFT);
    render.flash(from, 0xffa050, 34, 0.07);
    audio.shot('enemy', e.x - player.x);
    return onShot(e, from, to);
  }

  function kill(e, impulse, severed) {
    const i = list.indexOf(e);
    if (i < 0) return;
    list.splice(i, 1); dead.push(e);
    if (severed) e.s.sever(severed, impulse);
    e.s.die(impulse);
  }

  function crawl(e) {
    e.phase = 'crawl'; e.timer = range([8, 15]); e.cover = null; e.cry = 0.4;
    e.s.setState('crawl');
  }

  /** Oyuncunun mermisi: true dönerse öldü */
  function hit(e, part, impulse, player) {
    const w = wound(e, part);
    if (w.sever) { e.s.sever(part, impulse); audio.scream(e.x - player.x); }
    if (w.state === 'dead') { kill(e, impulse); audio.bodyfall(e.x - player.x); return true; }
    if (w.state === 'crawl' && e.phase !== 'crawl') crawl(e);
    else if (e.phase !== 'crawl' && e.phase !== 'move') hide(e, 0.8);
    return false;
  }

  /** Patlama: yakındaki sağlar ölür, uzuv kopar; cesetler de savrulur. */
  function blast(x, y, size, player) {
    for (const e of [...list, ...dead]) {
      const d = Math.hypot(e.x - x, 0.6) / size, alive = list.includes(e);
      if (d > 2.4) continue;
      const push = new THREE.Vector3(Math.sign(e.x - x || 1) * 5, 4, Math.random() - 0.3).multiplyScalar(1.2 / Math.max(0.6, d));
      if (d < 1.1) for (const limb of ['legL', 'legR', 'armL', 'armR']) if (Math.random() < 0.45) e.s.sever(limb, push);
      if (!alive) e.s.die(push);
      else if (d < 1.5) { kill(e, push); audio.bodyfall(e.x - player.x); }
      else if (standing(e)) { crawl(e); }
    }
  }

  function step(e, dt, goal, speed) {
    const d = goal - e.x;
    e.speed += (speed - e.speed) * Math.min(1, dt * 6);
    e.x += Math.sign(d) * Math.min(Math.abs(d), e.speed * dt);
    return Math.abs(goal - e.x) < 0.02;
  }

  function update(dt, player) {
    for (const e of [...list]) {
      e.timer -= dt; e.seen -= dt;
      const visible = e.x < player.edge - 0.3;
      switch (e.phase) {
        case 'wait': if (e.timer <= 0) { e.goal = choosePost(e, player); e.phase = 'move'; e.s.setState('run'); } else e.s.setState('crouch'); break;
        case 'move':
          if (step(e, dt, e.goal, ENEMY.run)) { e.open = !e.cover; e.speed = 0; hide(e, -0.8); }
          break;
        case 'hide': {
          e.s.aimAt(target(e, player));
          if (e.timer > 0) break;
          if (e.cover && !e.open && covers.integrity(e.cover) < 0.4) { e.open = true; e.s.setState('prone'); }
          // Arkada kalan, öndeki siper boşalınca ilerler
          const next = covers.list[player.index + 1];
          if ((!visible || (next && e.cover !== next && e.x > postX(next, 1) + 1)) && !e.open) {
            const was = e.cover, slot = e.slot, goal = choosePost(e, player);
            if (e.cover && goal < e.x - 0.5) { e.goal = goal; e.phase = 'move'; e.s.setState('run'); break; }
            e.cover = was; e.slot = slot;
          }
          if (!visible) { // siperi kadraj dışında: görünen yere sürünmeden koşup yatar
            e.goal = player.edge - 1.2 - e.slot * 0.8; e.cover = null; e.phase = 'move'; e.s.setState('run'); break;
          }
          if (e.x < player.x + 0.5 || shooters() >= maxShooters) { e.timer = 0.4; break; }
          e.phase = 'ready'; e.timer = ENEMY.ready;
          e.s.setState(e.open ? 'prone' : 'aim');
          break;
        }
        case 'ready':
          e.s.aimAt(target(e, player));
          if (e.timer <= 0) { e.phase = 'burst'; e.shots = burst(player); e.bursts = Math.random() < 0.5 ? 2 : 1; }
          break;
        case 'burst':
          e.s.aimAt(target(e, player));
          if (e.timer > 0) break;
          e.timer = ENEMY.rate;
          if (shoot(e, player)) e.shots = e.bursts = 0; // vurduğunu gören ateşi keser
          if (e.shots > 0) break;
          if (--e.bursts > 0 && e.mag > 5) { e.phase = 'gap'; e.timer = range([0.4, 0.7]); } else hide(e);
          break;
        case 'gap':
          e.s.aimAt(target(e, player));
          if (e.timer <= 0) { e.phase = 'burst'; e.shots = burst(player); }
          break;
        case 'crawl':
          if (e.x > player.x + 2.5) step(e, dt, e.x - 5, 0.22);
          if ((e.cry -= dt) <= 0) { audio.scream(e.x - player.x); e.cry = range([4, 7]); }
          if (e.timer <= 0) kill(e, null);
          break;
      }
      const z = e.side - lane(e.x, covers.list) * (e.phase === 'move' || e.phase === 'crawl' ? 1 : 0);
      e.s.group.position.set(e.x, world.groundY(e.x), THREE.MathUtils.damp(e.s.group.position.z, z, 9, dt));
      e.s.update(dt);
      e.s.group.visible = e.x < player.edge + 1.5;
    }
    for (const e of dead) { e.s.update(dt); e.s.group.visible = Math.abs(e.x - player.view) < player.half + 1.6; }
  }

  function clear() {
    for (const e of [...list, ...dead]) e.s.dispose();
    list.length = dead.length = 0;
  }

  return {
    list, dead, spawn, update, hit, blast, clear,
    get active() { return list.some(standing); },
    blocks: (x0, x1) => list.some((e) => standing(e) && e.x > x0 && e.x < x1),
  };
}
