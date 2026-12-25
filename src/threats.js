// Gökten gelenler: dron, top, el bombası. Üçü de önce duyulur ya da görünür, sonra vurur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FUSE, lob } from './rules.js';

const HOVER = 4.6; // yerden yükseklik
const HIT_RADIUS = 0.42;
const GRENADES = 3;
export const WHISTLE = 2.6; // ıslıktan patlamaya (sn): komşu sipere koşmaya yeter
const p = new THREE.Vector3(), q = new THREE.Vector3();

export function buildDrone() {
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

/** onBlast(pos, kind): kind 'bomb' | 'crash' | 'shell' | 'grenade' */
export function createThreats({ scene, groundY, fx, audio, render, onBlast, space = null }) {
  const { group, led } = buildDrone();
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2e24, roughness: 0.6 });
  const shape = mergeGeometries([new THREE.SphereGeometry(0.055, 8, 6).scale(1, 1.5, 1), new THREE.CylinderGeometry(0.018, 0.035, 0.12, 6).translate(0, 0.12, 0)]);
  const bomb = new THREE.Mesh(shape, dark);
  const grenades = Array.from({ length: GRENADES }, () => ({ mesh: new THREE.Mesh(shape, dark), on: false, landed: false, ours: false, fuse: 0, v: new THREE.Vector3() }));
  const all = [group, bomb, ...grenades.map((g) => g.mesh)];
  for (const o of all) { o.visible = false; o.castShadow = true; scene.add(o); }

  const shells = [];
  let drone = null, falling = null;

  /** Oyuncunun sağına uzaklık: sesin yönü. Eski haritada `me.z` yoktur ve bakış hep -z'dir. */
  const pan = (x, z, me) => me.z === undefined ? x - me.x : (x - me.x) * Math.cos(me.yaw ?? 0) + (z - me.z) * Math.sin(me.yaw ?? 0);

  function sendDrone(player) {
    if (drone) return;
    const side = (Math.random() - 0.5) * 16;
    // Giriş yönü: çoğunlukla görüş açısının kenarı, arada bir herhangi bir yan
    const a = player.z === undefined ? 0 : (player.yaw ?? 0) + (Math.random() < 0.75 ? (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.4) : Math.random() * Math.PI * 2);
    const ax = Math.sin(a), az = -Math.cos(a);
    drone = { ax, az, x: player.x + ax * 62 - az * side, y: 10, z: (player.z ?? 0) + az * 62 + ax * side, vx: 0, vy: 0, vz: 0, hp: 2, timer: 0, spin: 0, lock: 0, phase: 'approach', loaded: true, sound: audio.drone() };
    group.rotation.set(0, 0, 0);
  }

  function shell(x, player, witness = null, z = player.z ?? -.6) {
    render.horizon(player.x + 20, 0.8); // topun ağız alevi ıslıktan önce ufukta görünür
    shells.push({ x, z, witness, timer: WHISTLE + 0.6, heard: false, streak: false });
  }

  function endDrone() { drone.sound.stop(); drone = null; group.visible = false; }

  const chase = (v, d, max, dt) => v + THREE.MathUtils.clamp(THREE.MathUtils.clamp(d * 1.6, -max, max) - v, -8 * dt, 8 * dt);
  /** Hedef oyuncuya göredir: giriş yönünde `out`, onun sağında `side` metre. */
  function steer(d, player, out, side, y, max, dt) {
    const x = player.x + d.ax * out - d.az * side, z = (player.z ?? 0) + d.az * out + d.ax * side;
    d.vx = chase(d.vx, x - d.x, max, dt); d.vz = chase(d.vz, z - d.z, max, dt);
    d.vy += ((y - d.y) * 1.5 - d.vy) * Math.min(1, dt * 3);
  }

  /** Yolun üstündeki en yüksek duvar ya da çatı: dron içinden değil üstünden geçer. Eski haritada space yoktur. */
  const above = [];
  function roof(d) {
    let top = -Infinity;
    const v = Math.hypot(d.vx, d.vz) || 1;
    for (let k = 0; k <= 9; k += 1.5) for (const s of space.near(d.x + d.vx / v * k, d.z + d.vz / v * k, 0.9, above)) if (s.material !== 'water' && !s.cover) top = Math.max(top, s.y1);
    return top;
  }
  /** Bu karedeki yolda katı varsa çarpma noktasını out'a yazar. */
  function blocked(x, y, z, x1, y1, z1, out) {
    const hit = space?.raycast(out.set(x, y, z), q.set(x1, y1, z1));
    if (hit) out.lerp(q, Math.max(0, hit.t - 0.02));
    return !!hit;
  }

  function updateDrone(dt, time, player) {
    const d = drone, high = space && d.phase !== 'fall' ? roof(d) + 1.4 : -Infinity, hover = Math.max(player.y + HOVER, high) + Math.sin(time * 1.7) * 0.12;
    const px = d.x - player.x, pz = d.z - (player.z ?? 0), out = px * d.ax + pz * d.az;
    d.timer -= dt;
    switch (d.phase) {
      case 'approach': steer(d, player, 10, 1.5, hover + 1, 13, dt); if (out < 11) { d.phase = 'look'; d.timer = 2.2; } break;
      case 'look': steer(d, player, 9, 1.5, hover + 0.4, 3, dt); if (d.timer <= 0) d.phase = 'hunt'; break;
      case 'hunt':
        steer(d, player, 0.1, 0, hover, 4.4, dt);
        // Üstüne gelince kilitlenir; bir kez kilitlendi mi oyuncu kaçsa da olduğu yere bırakır
        if (d.lock > 0 || Math.hypot(px, pz) < 0.8) d.lock += dt;
        if (d.lock > 1) {
          falling = { x: d.x, y: d.y - 0.2, z: d.z, v: 0 };
          d.loaded = false; d.phase = 'leave'; d.timer = 0; d.vy = 1;
        }
        break;
      case 'leave': steer(d, player, 70, pz * d.ax - px * d.az + 3, hover + 7, 12, dt); if (out > 58 || d.timer < -30) return endDrone(); break;
      case 'fall':
        d.vy -= 9.8 * dt; d.spin += dt * 9;
        if (Math.random() < dt * 14) fx.smoke(p.set(d.x, d.y, d.z), 0.25);
        if (blocked(d.x, d.y, d.z, d.x + d.vx * dt, d.y + d.vy * dt, d.z + d.vz * dt, p) || d.y <= groundY(d.x, d.z) + 0.15) {
          if (d.y <= groundY(d.x, d.z) + 0.15) p.set(d.x, groundY(d.x, d.z) + 0.15, d.z);
          onBlast(p, d.loaded ? 'bomb' : 'crash');
          return endDrone();
        }
        break;
    }
    if (player.dead && d.phase !== 'fall') d.phase = 'leave';
    if (d.phase !== 'fall' && (d.y < high - 1 || blocked(d.x, d.y, d.z, d.x + d.vx * dt, d.y + d.vy * dt, d.z + d.vz * dt, p))) { d.vx = d.vz = 0; d.vy = Math.max(d.vy, 5); } // önce yükselir
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    group.position.set(d.x, d.y, d.z);
    group.rotation.set(THREE.MathUtils.clamp(d.vz * 0.04, -0.4, 0.4) + d.spin, d.spin * 0.6, THREE.MathUtils.clamp(-d.vx * 0.05, -0.4, 0.4) + d.spin * 0.7);
    group.visible = true;
    led.visible = Math.sin(time * (d.lock > 0 ? 34 : 9)) > -0.2; // kilitlenince ışığı hızlanır
    bomb.visible = d.loaded;
    bomb.position.set(d.x, d.y - 0.16, d.z);
    const dx = d.x - player.x, dz = d.z - (player.z ?? 0), speed = Math.hypot(d.vx, d.vz);
    d.sound.set(pan(d.x, d.z, player), Math.hypot(dx, d.y - 1, dz), d.phase === 'fall' ? 0.15 : THREE.MathUtils.clamp(0.42 + speed * 0.05 + d.vy * 0.2, 0, 1));
  }

  // ---- El bombası ----
  function toss(from, x, z, ours) {
    const g = grenades.find((k) => !k.on);
    if (!g) return false;
    g.on = true; g.landed = false; g.ours = ours; g.fuse = FUSE;
    g.mesh.position.copy(from); g.mesh.visible = true;
    lob(from, q.set(x, groundY(x, z) + 0.06, z), 0.7 + from.distanceTo(q) * 0.035, g.v);
    return true;
  }

  function updateGrenade(g, dt, player) {
    const o = g.mesh.position;
    if (g.landed) { if ((g.fuse -= dt) <= 0) { burst(g); } return; }
    g.v.y -= 9.8 * dt; o.addScaledVector(g.v, dt);
    g.mesh.rotation.x += dt * 9; g.mesh.rotation.z += dt * 6;
    if (o.y > groundY(o.x, o.z) + 0.06 || g.v.y > 0) return;
    o.y = groundY(o.x, o.z) + 0.06; g.landed = true;
    audio.impact('metal', pan(o.x, o.z, player));
    if (g.ours) burst(g); // geri atılanın süresi yolda doldu
  }
  function burst(g) { g.on = g.mesh.visible = false; onBlast(p.copy(g.mesh.position), 'grenade'); }

  /** Oyuncunun elinin altındaki bomba */
  const reach = (player) => grenades.find((g) => g.on && g.landed && !g.ours && Math.hypot(g.mesh.position.x - player.x, g.mesh.position.z - (player.z ?? 0)) < 1.9) ?? null;

  function update(dt, time, player) {
    if (drone) updateDrone(dt, time, player);
    if (falling) {
      const f = falling;
      f.v += 9.8 * dt;
      const onRoof = blocked(f.x, f.y, f.z, f.x, f.y - f.v * dt, f.z, p);
      f.y = onRoof ? p.y : f.y - f.v * dt;
      bomb.visible = true; bomb.position.set(f.x, f.y, f.z);
      if (onRoof || f.y <= groundY(f.x, f.z) + 0.12) {
        falling = null; bomb.visible = false;
        onBlast(p.set(f.x, onRoof ? f.y + 0.1 : groundY(f.x, f.z) + 0.12, f.z), 'bomb');
      }
    }
    for (const g of grenades) if (g.on) updateGrenade(g, dt, player);
    for (const s of [...shells]) {
      s.timer -= dt;
      if (!s.heard && s.timer <= WHISTLE) { s.heard = true; audio.whistle(pan(s.x, s.z, player), WHISTLE); }
      if (!s.streak && s.timer < 0.13) { // düşen merminin son anı
        s.streak = true;
        fx.tracer(p.set(s.x + 3, 26, s.z - 14), q.set(s.x, groundY(s.x, s.z) + 0.2, s.z));
      }
      if (s.timer > 0) continue;
      shells.splice(shells.indexOf(s), 1);
      onBlast(p.set(s.x, groundY(s.x, s.z) + 0.1, s.z), 'shell', false, s.witness);
    }
  }

  return {
    sendDrone, shell, toss, reach, update, shells, grenades,
    get drone() { return drone; },
    get free() { return grenades.filter((g) => g.on && !g.ours).length < 1; },
    drop(g) { g.on = g.mesh.visible = false; },
    /** trace() hedefi: soldier.hitTest ile aynı biçim */
    hitTest(a, b) {
      if (!drone || drone.phase === 'fall') return null;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const t = ((drone.x - a.x) * dx + (drone.y - a.y) * dy + (drone.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz);
      if (t <= 0 || t >= 1) return null;
      return Math.hypot(a.x + dx * t - drone.x, a.y + dy * t - drone.y, a.z + dz * t - drone.z) < HIT_RADIUS ? { part: 'drone', t } : null;
    },
    /** true: düştü */
    hit(damage = 1) {
      drone.hp -= damage;
      if (drone.hp > 0) { drone.vy = 1.2; return false; }
      drone.phase = 'fall'; drone.vx *= 0.5; drone.vz *= 0.5; drone.vy = 0.5;
      return true;
    },
    /** Yönü gösterilecek tehlikeler: fn(x, y, z, urgency) */
    warn(fn) {
      for (const s of shells) if (s.heard) fn(s.x, groundY(s.x, s.z), s.z, 1 - s.timer / WHISTLE);
      for (const g of grenades) if (g.on && g.landed && !g.ours) fn(g.mesh.position.x, g.mesh.position.y + 0.15, g.mesh.position.z, 1 - g.fuse / FUSE);
      if (drone && (drone.phase === 'hunt' || drone.phase === 'look')) fn(drone.x, drone.y, drone.z, drone.lock > 0 ? 0.9 : 0.2);
      if (falling) fn(falling.x, falling.y, falling.z, 1);
    },
    clear() {
      if (drone) endDrone();
      falling = null; shells.length = 0;
      for (const g of grenades) g.on = false;
      for (const o of all) o.visible = false;
    },
  };
}
