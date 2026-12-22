// Gökten gelenler: dron ve top. İkisi de önce duyulur, sonra görünür, en son vurur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HOVER = 4.3; // yerden yükseklik; yatay telefonda kadrajın içinde
const HIT_RADIUS = 0.42;
export const WHISTLE = 2.7; // ıslıktan patlamaya (sn): en uzak siper koşusundan biraz uzun
const p = new THREE.Vector3(), q = new THREE.Vector3();

function buildDrone() {
  const parts = [], box = (w, h, d, x, y, z, ry = 0) => parts.push(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z));
  box(0.26, 0.07, 0.15, 0, 0, 0); box(0.17, 0.05, 0.11, -0.02, 0.055, 0); box(0.05, 0.06, 0.07, 0.14, -0.04, 0);
  for (const a of [0.7, -0.7]) box(0.74, 0.022, 0.03, 0, 0.01, 0, a);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 0.28, z = sz * 0.238;
    parts.push(new THREE.CylinderGeometry(0.026, 0.03, 0.06, 7).translate(x, 0.04, z));
    box(0.014, 0.12, 0.014, x * 0.55, -0.09, z * 0.55);
  }
  const body = new THREE.Mesh(mergeGeometries(parts.map((g) => g.toNonIndexed())), new THREE.MeshStandardMaterial({ color: 0x1c1f20, roughness: 0.55 }));
  body.castShadow = true;
  const discs = mergeGeometries([-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.CircleGeometry(0.17, 16).rotateX(-Math.PI / 2).translate(sx * 0.28, 0.078, sz * 0.238))));
  const rotors = new THREE.Mesh(discs, new THREE.MeshStandardMaterial({ color: 0x8a9396, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4).translate(0.05, -0.05, 0.08), new THREE.MeshBasicMaterial({ color: 0xff2a14, fog: false }));
  const group = new THREE.Group();
  group.add(body, rotors, led);
  return { group, led };
}

export function createThreats({ scene, world, covers, fx, audio, render, onBlast }) {
  const { group, led } = buildDrone();
  const bomb = new THREE.Mesh(
    mergeGeometries([new THREE.SphereGeometry(0.055, 8, 6).scale(1, 1.5, 1), new THREE.CylinderGeometry(0.018, 0.035, 0.12, 6).translate(0, 0.12, 0)]),
    new THREE.MeshStandardMaterial({ color: 0x2b2e24, roughness: 0.6 }),
  );
  bomb.castShadow = true;
  group.visible = bomb.visible = false;
  scene.add(group, bomb);

  const shells = [];
  let drone = null, falling = null;

  const roofAt = (x) => world.roofs.some((r) => x > r.x0 - 0.5 && x < r.x1 + 0.5);

  function ghost(player) { startDrone({ x: player.x + 75, y: 17, phase: 'ghost', bombs: 0 }); }
  function sendDrone(player, bombs) { startDrone({ x: player.x + 42, y: 8, phase: 'approach', bombs }); }
  function startDrone(d) {
    drone?.sound.stop();
    drone = { vx: 0, vy: 0, hp: 2, timer: 0, age: 0, spin: 0, ...d, sound: audio.drone() };
    group.rotation.set(0, 0, 0);
  }

  function shell(x, player) {
    render.horizon(player.x + 26, 0.8); // topun ağız alevi ıslıktan önce ufukta görünür
    shells.push({ x, timer: WHISTLE + 0.7, heard: false });
  }

  function endDrone() { drone.sound.stop(); drone = null; group.visible = false; }

  function dropBomb() {
    falling = { x: drone.x, y: drone.y - 0.2, v: 0 };
    drone.bombs--; drone.phase = 'dropped'; drone.timer = 1.6; drone.vy = 0.8; // yükten kurtulunca sıçrar
  }

  function steer(d, tx, ty, max, dt) {
    const want = THREE.MathUtils.clamp((tx - d.x) * 1.6, -max, max);
    d.vx += THREE.MathUtils.clamp(want - d.vx, -7 * dt, 7 * dt);
    d.vy += ((ty - d.y) * 1.5 - d.vy) * Math.min(1, dt * 3);
  }

  function updateDrone(dt, time, player) {
    const d = drone, ground = world.groundY(d.x), hover = world.groundY(player.x) + HOVER + Math.sin(time * 1.7) * 0.12;
    d.timer -= dt; d.age += dt;
    const over = Math.abs(d.x - player.x);
    switch (d.phase) {
      case 'ghost': d.vx = -14; if (d.x < player.x - 75) return endDrone(); break;
      case 'approach': steer(d, player.x + 6, hover, 8.5, dt); if (d.x < player.x + 6.8) { d.phase = 'look'; d.timer = 2.4; } break;
      case 'look': steer(d, player.x + 6, hover, 3, dt); if (d.timer <= 0) { d.phase = 'hunt'; d.timer = 0; d.lock = 0; } break;
      case 'hunt':
        steer(d, player.x, hover, 3.9, dt);
        // Üstüne gelince kilitlenir; bir kez kilitlendi mi oyuncu kaçsa da olduğu yere bırakır
        if (d.lock > 0 || over < 0.8) d.lock += dt;
        if (d.lock > 1.1) dropBomb();
        break;
      case 'dropped':
        steer(d, player.x, hover, 2, dt);
        if (d.timer <= 0) d.phase = d.bombs > 0 && !player.dead ? 'hunt' : 'leave';
        d.lock = 0;
        break;
      case 'leave': steer(d, d.x + 20, hover + 5, 9, dt); if (d.x > player.x + 48) return endDrone(); break;
      case 'fall':
        d.vy -= 9.8 * dt; d.spin += dt * 9;
        if (Math.random() < dt * 14) fx.smoke(p.set(d.x, d.y, 0), 0.25);
        if (d.y <= ground + 0.15) {
          const live = d.bombs > 0;
          onBlast(p.set(d.x, ground + 0.15, 0), live ? 'bomb' : 'crash');
          return endDrone();
        }
        break;
    }
    if (player.dead && d.phase !== 'ghost' && d.phase !== 'fall') d.phase = 'leave';
    d.x += d.vx * dt; d.y += d.vy * dt;
    group.position.set(d.x, d.y, 0);
    group.rotation.set(Math.sin(time * 2.3) * 0.05 + d.spin, d.spin * 0.6, THREE.MathUtils.clamp(-d.vx * 0.05, -0.4, 0.4) + d.spin * 0.7);
    group.visible = d.phase !== 'ghost' && Math.abs(d.x - player.view) < player.half + 1;
    // Kilitlenince ışığı hızlanır
    led.visible = Math.sin(time * (d.lock > 0 ? 34 : 9)) > -0.2;
    bomb.visible = d.bombs > 0 && group.visible;
    if (bomb.visible) bomb.position.set(d.x, d.y - 0.16, 0);
    const dx = d.x - player.x;
    d.sound.set(dx, Math.hypot(dx, d.y - 1), d.phase === 'fall' ? 0.15 : THREE.MathUtils.clamp(0.42 + Math.abs(d.vx) * 0.05 + d.vy * 0.2, 0, 1));
  }

  function update(dt, time, player) {
    if (drone) updateDrone(dt, time, player);
    if (falling) {
      falling.v += 9.8 * dt; falling.y -= falling.v * dt;
      bomb.visible = true; bomb.position.set(falling.x, falling.y, 0);
      const roof = roofAt(falling.x), floor = world.groundY(falling.x) + (roof ? 3.0 : 0.12);
      if (falling.y <= floor) {
        const x = falling.x;
        falling = null; bomb.visible = false;
        onBlast(p.set(x, floor, 0), roof ? 'roof' : 'bomb');
      }
    }
    for (const s of [...shells]) {
      s.timer -= dt;
      if (!s.heard && s.timer <= WHISTLE) { s.heard = true; audio.whistle(s.x - player.x, WHISTLE); }
      if (!s.streak && s.timer < 0.13) { // düşen merminin son anı
        s.streak = true;
        const y = world.groundY(s.x);
        fx.tracer(p.set(s.x + 9, y + 26, -2), q.set(s.x, y + 0.2, 0));
      }
      if (s.timer > 0) continue;
      shells.splice(shells.indexOf(s), 1);
      onBlast(p.set(s.x, world.groundY(s.x) + 0.1, 0), 'shell');
    }
  }

  return {
    ghost, sendDrone, shell, update, roofAt, shells,
    get drone() { return drone; },
    get active() { return !!(drone || falling || shells.length); },
    /** trace() hedefi: soldier.hitTest ile aynı biçim */
    hitTest(a, b) {
      if (!group.visible || !drone || drone.phase === 'fall') return null;
      const dx = b.x - a.x, dy = b.y - a.y, t = ((drone.x - a.x) * dx + (drone.y - a.y) * dy) / (dx * dx + dy * dy);
      return t > 0 && t < 1 && Math.hypot(a.x + dx * t - drone.x, a.y + dy * t - drone.y) < HIT_RADIUS ? { part: 'drone', t } : null;
    },
    hit() { if (--drone.hp <= 0) { drone.phase = 'fall'; drone.vx *= 0.5; drone.vy = 0.5; } else drone.vy = 1.2; },
    /** Yönü gösterilecek tehlike: { x, y, urgency, falls? } ya da null */
    warn(player) {
      const s = shells.find((k) => k.heard);
      if (s) return { x: s.x, y: 9, urgency: 1 - s.timer / WHISTLE, falls: true };
      if (drone && !['ghost', 'leave', 'fall'].includes(drone.phase) && !group.visible) return { x: drone.x, y: drone.y, urgency: 0.2 };
      return null;
    },
    clear() { if (drone) endDrone(); falling = null; shells.length = 0; group.visible = bomb.visible = false; },
  };
}
