// Dost birlik: yan siperlerde bizimle savaşır, bastırılır, siperi eriyince yer değiştirir, ölür.
import * as THREE from 'three';
import { ALLY, pickPost, range, wound } from './rules.js';
import { discharge } from './gunner.js';

const from = new THREE.Vector3(), to = new THREE.Vector3();
const COUNT = 3, KEEP = 4; // birlik ve yerde kalan ceset
const rnd = Math.random;

/** foes: düşmanın hedef listesi; dostlar oraya eklenir (ilki oyuncudur) · onShot(from, to) */
export function createAllies({ scene, groundY, covers, fx, audio, render, createSoldier, foes, enemies, onShot }) {
  const list = [], dead = [], back = [], gear = { fx, render, audio };
  let spots = [], seed = 300, current = 1;

  const good = (i) => covers.integrity(spots[i].cover) > 0.5;
  const taken = (i, but) => list.some((a) => a !== but && a.post === i);

  function send(player, arrive) {
    const post = pickPost(spots.length, player.index, list.length % 2 ? player.index - 2 : player.index + 1, good, (i) => taken(i));
    if (post < 0) return false;
    const s = createSoldier({ side: 'ally', seed: seed++, groundY });
    const a = { s, post, x: spots[post].x, y: 0, z: 0, state: 'crouch', dead: false, hp: ALLY.hp, limbs: {}, phase: 'hide', timer: 1 + rnd() * 2, shots: 0, mag: 30, sup: 0, speed: 0, mark: null };
    a.hitTest = s.hitTest;
    if (arrive) { a.x += (a.x > player.x ? 1 : -1) * 16; a.phase = 'move'; }
    s.onBleed = (pos) => fx.drip(pos);
    s.setFacing(Math.PI / 2, true);
    a.y = groundY(a.x);
    s.group.position.set(a.x, a.y, 0);
    scene.add(s.group);
    list.push(a); foes.push(a);
    return true;
  }

  function reset(spots_, player) { spots = spots_; for (let i = 0; i < COUNT; i++) send(player, false); }

  /** Ölenin yerine yenisi, en erken ALLY.back dalga sonra. */
  function wave(n, player) {
    for (let i = back.length - 1; i >= 0; i--) if (n >= back[i] && send(player, true)) { back.splice(i, 1); break; }
    current = n;
  }

  function kill(a, impulse, x) {
    const i = list.indexOf(a);
    if (i < 0) return;
    list.splice(i, 1); foes.splice(foes.indexOf(a), 1); dead.push(a);
    a.dead = true; a.age = 0; a.s.die(impulse);
    back.push(current + ALLY.back);
    audio.bodyfall(a.x - x, 0);
    if (dead.length > KEEP) dead.shift().s.dispose();
  }

  function hide(a) {
    a.phase = 'hide'; a.timer = range(ALLY.hide);
    if (a.mag < 6) { a.mag = 30; a.s.reload(2.6); a.timer = Math.max(a.timer, 2.8); }
    pose(a, 'crouch');
  }
  function pose(a, state) { a.state = state; a.s.setState(state); }

  function hit(a, part, impulse, x) {
    const w = wound(a, part, 1);
    if (w.sever) a.s.sever(part, impulse);
    if (w.state !== 'alive') { audio.scream(a.x - x, 0); kill(a, impulse, x); return; }
    audio.groan(a.x - x, 0); a.s.flinch(impulse); a.sup = 1.2;
    if (a.phase !== 'move') hide(a);
  }

  function suppress(a, amount) {
    a.sup = Math.min(1.3, a.sup + amount);
    if (a.sup > 0.9 && a.phase === 'burst') hide(a);
  }

  function blast(pos, size, x) {
    for (const a of [...list]) {
      const dx = a.x - pos.x, d = Math.hypot(dx, pos.z, 0.4) / size;
      if (d < 1.6) kill(a, new THREE.Vector3(dx, 0, -pos.z).setLength(4).setY(3.5), x);
      else if (d < 3) a.sup = 1.3;
    }
  }

  /** Karşısındaki, ayaktaki en yakın düşman */
  function look(a) {
    let best = null, d = Infinity;
    for (const e of enemies) {
      const aside = Math.abs(e.x - a.x);
      if (e.phase === 'crawl' || aside > -e.z * 0.8) continue;
      const c = -e.z + aside + (e.phase === 'hide' ? 12 : 0) + rnd() * 8;
      if (c < d) { d = c; best = e; }
    }
    return best;
  }

  function think(a, dt, player) {
    a.timer -= dt; a.sup = Math.max(0, a.sup - dt * 0.35);
    if (a.phase === 'move') {
      const goal = spots[a.post].x, d = goal - a.x;
      a.speed = Math.min(ALLY.run, a.speed + 14 * dt);
      a.x += Math.sign(d) * Math.min(Math.abs(d), a.speed * dt);
      a.s.setFacing(d >= 0 ? 0 : Math.PI); if (a.state !== 'run') pose(a, 'run');
      if (Math.abs(goal - a.x) < 0.01) { a.speed = 0; a.s.setFacing(Math.PI / 2); hide(a); }
      return;
    }
    if (a.phase === 'hide') {
      if (a.timer > 0) return;
      // Siperi eridiyse, oyuncu geldiyse ya da birlikten koptuysa yer değiştirir
      if (!good(a.post) || a.post === player.index || Math.abs(a.post - player.index) > 4) {
        const post = pickPost(spots.length, player.index, a.post, good, (i) => taken(i, a) || i === a.post);
        if (post >= 0) { a.post = post; a.phase = 'move'; return; }
      }
      a.mark = look(a);
      if (a.sup > 0.6 || !a.mark) { a.timer = 0.6; return; }
      a.phase = 'burst'; a.timer = ALLY.ready; a.shots = Math.round(range(ALLY.burst)); pose(a, 'aim');
      return;
    }
    const e = a.mark;
    if (!enemies.includes(e) || a.shots <= 0 || a.mag <= 0) { hide(a); return; }
    to.set(e.x, groundY(e.x, e.z) + (e.s.state === 'prone' ? 0.35 : 1), e.z);
    a.s.aimAt(to);
    if (a.timer > 0) return;
    a.timer = ALLY.rate; a.shots--; a.mag--;
    const r = ALLY.spread * -e.z * Math.sqrt(rnd()), k = rnd() * Math.PI * 2;
    to.x += Math.cos(k) * r; to.y += Math.sin(k) * r * 0.7;
    discharge(gear, a.s, spots[a.post].cover.z, a.x - player.x, 0, from, to);
    a.lastShot = 0;
    onShot(from, to);
  }

  function update(dt, player) {
    for (const a of [...list]) {
      a.lastShot = (a.lastShot ?? Infinity) + dt;
      think(a, dt, player);
      a.y = groundY(a.x);
      a.s.group.position.set(a.x, a.y, 0);
      a.s.update(dt);
    }
    for (const a of dead) { a.age += dt; if (a.age < 9) a.s.update(dt); }
  }

  function clear() {
    for (const a of [...list, ...dead]) a.s.dispose();
    list.length = dead.length = back.length = 0; foes.length = 1; current = 1;
  }

  return { list, dead, reset, wave, update, hit, suppress, blast, clear, taken: (i) => taken(i) };
}
