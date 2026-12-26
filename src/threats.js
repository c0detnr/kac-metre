// Gökten gelenler: dron, top, el bombası. Üçü de önce duyulur ya da görünür, sonra vurur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FUSE, lob } from './rules.js';

const HOVER = 4.6; // yerden yükseklik
const HIT_RADIUS = 0.42;
const LOST = 3; // çatı altına gireni bu kadar arar (sn)
const DIVE = { from: 24, speed: 12.5, turn: 9, lock: 0.8, burst: 0.9, tired: 14 }; // dalan dron: kilitlendiği uzaklık (m), hız, dönüş ivmesi, uyarı (sn), patladığı uzaklık (m), hedefi göremezse vazgeçme (sn)
const SCOUT = { high: 13, orbit: 15, spot: 2.5, stay: 24 }; // keşif: yükseklik ve daire (m), yer bildirmeden önce görmesi, kalış (sn)
const GRENADES = 4;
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

/** onBlast(pos, kind, own): own oyuncunun attığı el bombası · kind 'bomb' | 'crash' | 'shell' | 'grenade' · onSpot(): keşif dronu oyuncuyu bildirdi · max: aynı anda havadaki dron */
export function createThreats({ scene, groundY, fx, audio, render, onBlast, onSpot = () => {}, space = null, max = 1 }) {
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2e24, roughness: 0.6 });
  const shape = mergeGeometries([new THREE.SphereGeometry(0.055, 8, 6).scale(1, 1.5, 1), new THREE.CylinderGeometry(0.018, 0.035, 0.12, 6).translate(0, 0.12, 0)]);
  const pool = Array.from({ length: max }, () => ({ ...buildDrone(), bomb: new THREE.Mesh(shape, dark), busy: false }));
  const grenades = Array.from({ length: GRENADES }, () => ({ mesh: new THREE.Mesh(shape, dark), on: false, landed: false, ours: false, fuse: 0, v: new THREE.Vector3() }));
  const all = [...pool.flatMap((k) => [k.group, k.bomb]), ...grenades.map((g) => g.mesh)];
  for (const o of all) { o.visible = false; o.castShadow = true; scene.add(o); }

  const shells = [], drones = [], falling = [];

  /** Oyuncunun sağına uzaklık: sesin yönü. Eski haritada `me.z` yoktur ve bakış hep -z'dir. */
  const pan = (x, z, me) => me.z === undefined ? x - me.x : (x - me.x) * Math.cos(me.yaw ?? 0) + (z - me.z) * Math.sin(me.yaw ?? 0);

  /** kind: 'bomb' üstüne gelip bırakır · 'dive' hedefin üstüne dalar · 'scout' yukarıdan yer bildirir. prey: hedef, verilmezse oyuncu. */
  function sendDrone(player, kind = 'bomb', prey = player) {
    const body = pool.find((k) => !k.busy);
    if (!body) return false;
    const side = (Math.random() - 0.5) * 16, turn = Math.random() * Math.PI * 2;
    // Bombacı çoğunlukla görüş açısının kenarından, ötekiler her yönden gelir
    const a = player.z === undefined ? 0 : kind !== 'bomb' ? turn : (player.yaw ?? 0) + (Math.random() < 0.75 ? (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.4) : turn);
    const ax = Math.sin(a), az = -Math.cos(a);
    const d = { kind, prey, body, ax, az, x: prey.x + ax * 62 - az * side, y: 10, z: (prey.z ?? 0) + az * 62 + ax * side, vx: 0, vy: 0, vz: 0, hp: kind === 'dive' ? 1 : 2, timer: 0, spin: 0, lock: 0, seen: 0, age: 0, lost: 0, last: null, phase: 'approach', loaded: kind !== 'scout', sound: audio.drone() };
    d.target = { drone: d, hitTest: (from, to) => strike(d, from, to) };
    body.busy = true; body.group.rotation.set(0, 0, 0);
    drones.push(d);
    return true;
  }

  function shell(x, player, witness = null, z = player.z ?? -.6) {
    render.horizon(player.x + 20, 0.8); // topun ağız alevi ıslıktan önce ufukta görünür
    shells.push({ x, z, witness, timer: WHISTLE + 0.6, heard: false, streak: false });
  }

  function endDrone(d) { d.sound.stop(); drones.splice(drones.indexOf(d), 1); d.body.group.visible = d.body.bomb.visible = false; if (!falling.some((f) => f.body === d.body)) d.body.busy = false; }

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

  /** Hedefi görüyor mu: arada duvar ya da çatı yok. */
  const clear = (d) => !d.prey.indoor && !space?.raycast(p.set(d.x, d.y, d.z), q.set(d.prey.x, d.prey.y + 1, d.prey.z ?? 0));
  function updateDrone(d, dt, time, me) {
    // Hedef çatı altına girince dron onu son gördüğü yerde arar, bulamayınca gider
    const hidden = !!d.prey.indoor;
    if (!hidden || !d.last) d.last = { x: d.prey.x, y: d.prey.y, z: d.prey.z };
    d.lost = hidden ? d.lost + dt : 0;
    if (d.lost > LOST && (d.phase === 'approach' || d.phase === 'watch' || d.phase === 'look' || d.phase === 'hunt')) { d.phase = 'leave'; d.timer = 0; }
    const player = hidden ? d.last : d.prey, { group, led, bomb } = d.body, high = space && d.phase !== 'fall' ? roof(d) + 1.4 : -Infinity, hover = Math.max(player.y + HOVER, high) + Math.sin(time * 1.7) * 0.12;
    const px = d.x - player.x, pz = d.z - (player.z ?? 0), out = px * d.ax + pz * d.az;
    d.timer -= dt; d.age += dt;
    switch (d.phase) {
      case 'approach':
        if (d.kind === 'scout') { steer(d, player, SCOUT.orbit, 0, Math.max(player.y + SCOUT.high, high), 13, dt); if (out < SCOUT.orbit + 3) { d.phase = 'watch'; d.timer = SCOUT.stay; } break; }
        if (d.kind === 'dive') {
          steer(d, player, DIVE.from * 0.6, 0, Math.max(player.y + 8, high), 14, dt);
          d.lock = Math.hypot(px, pz) < DIVE.from && clear(d) ? d.lock + dt : 0;
          if (d.lock > DIVE.lock) d.phase = 'dive'; else if (d.age > DIVE.tired) { d.phase = 'leave'; d.timer = 0; }
          break;
        }
        steer(d, player, 10, 1.5, hover + 1, 13, dt); if (out < 11) { d.phase = 'look'; d.timer = 2.2; } break;
      case 'watch': { // daire çizer; oyuncuyu yeterince görürse yerini bildirir, çatı altında izini kaybeder
        const a = Math.atan2(d.ax, -d.az) + dt * 0.35;
        d.ax = Math.sin(a); d.az = -Math.cos(a);
        steer(d, player, SCOUT.orbit, 0, Math.max(player.y + SCOUT.high, high), 9, dt);
        d.seen = clear(d) ? d.seen + dt : 0; d.lock = d.seen;
        if (d.seen > SCOUT.spot) { d.seen = -6; onSpot(); }
        if (d.timer <= 0) { d.phase = 'leave'; d.timer = 0; }
        break;
      }
      case 'dive': { // dönüşü sınırlı: son anda yana kaçanı ya da siperin ardına geçeni ıskalar
        const dx = player.x - d.x, dy = player.y + 1 - d.y, dz = (player.z ?? 0) - d.z, l = Math.hypot(dx, dy, dz) || 1, k = DIVE.turn * dt;
        const ex = dx / l * DIVE.speed - d.vx, ey = dy / l * DIVE.speed - d.vy, ez = dz / l * DIVE.speed - d.vz, e = Math.hypot(ex, ey, ez) || 1, m = Math.min(1, k / e);
        d.vx += ex * m; d.vy += ey * m; d.vz += ez * m; d.lock = 1;
        const x = d.x + d.vx * dt, y = d.y + d.vy * dt, z = d.z + d.vz * dt, floor = groundY(x, z) + 0.15;
        if (l < DIVE.burst || y <= floor || blocked(d.x, d.y, d.z, x, y, z, p)) {
          if (l < DIVE.burst || y <= floor) p.set(d.x, Math.max(d.y, floor), d.z);
          onBlast(p, 'bomb');
          return endDrone(d);
        }
        break;
      }
      case 'look': steer(d, player, 9, 1.5, hover + 0.4, 3, dt); if (d.timer <= 0) d.phase = 'hunt'; break;
      case 'hunt':
        steer(d, player, 0.1, 0, hover, 4.4, dt);
        // Üstüne gelince kilitlenir; bir kez kilitlendi mi oyuncu kaçsa da olduğu yere bırakır
        if (d.lock > 0 || (!hidden && Math.hypot(px, pz) < 0.8)) d.lock += dt;
        if (d.lock > 1) {
          falling.push({ body: d.body, x: d.x, y: d.y - 0.2, z: d.z, v: 0 });
          d.loaded = false; d.phase = 'leave'; d.timer = 0; d.vy = 1;
        }
        break;
      case 'leave': steer(d, player, 70, pz * d.ax - px * d.az + 3, hover + 7, 12, dt); if (out > 58 || d.timer < -30) return endDrone(d); break;
      case 'fall':
        d.vy -= 9.8 * dt; d.spin += dt * 9;
        if (Math.random() < dt * 14) fx.smoke(p.set(d.x, d.y, d.z), 0.25);
        if (blocked(d.x, d.y, d.z, d.x + d.vx * dt, d.y + d.vy * dt, d.z + d.vz * dt, p) || d.y <= groundY(d.x, d.z) + 0.15) {
          if (d.y <= groundY(d.x, d.z) + 0.15) p.set(d.x, groundY(d.x, d.z) + 0.15, d.z);
          onBlast(p, d.loaded ? 'bomb' : 'crash');
          return endDrone(d);
        }
        break;
    }
    if (d.prey.dead && d.phase !== 'fall' && d.phase !== 'leave') { d.phase = 'leave'; d.timer = 0; }
    if (d.phase !== 'fall' && d.phase !== 'dive' && (d.y < high - 1 || blocked(d.x, d.y, d.z, d.x + d.vx * dt, d.y + d.vy * dt, d.z + d.vz * dt, p))) { d.vx = d.vz = 0; d.vy = Math.max(d.vy, 5); } // önce yükselir
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    group.position.set(d.x, d.y, d.z);
    group.rotation.set(THREE.MathUtils.clamp(d.vz * 0.04, -0.4, 0.4) + d.spin, d.spin * 0.6, THREE.MathUtils.clamp(-d.vx * 0.05, -0.4, 0.4) + d.spin * 0.7);
    group.visible = true;
    led.visible = Math.sin(time * (d.lock > 0 ? 34 : 9)) > -0.2; // kilitlenince ışığı hızlanır
    if (d.loaded) { bomb.visible = true; bomb.position.set(d.x, d.y - 0.16, d.z); }
    const dx = d.x - me.x, dz = d.z - (me.z ?? 0), speed = Math.hypot(d.vx, d.vz);
    d.sound.set(pan(d.x, d.z, me), Math.hypot(dx, d.y - 1, dz), d.phase === 'fall' ? 0.15 : d.phase === 'dive' ? 1 : THREE.MathUtils.clamp(0.42 + speed * 0.05 + d.vy * 0.2, 0, 1));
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
    const { x, y, z } = o;
    g.v.y -= 9.8 * dt; o.addScaledVector(g.v, dt);
    if (g.ours && blocked(x, y, z, o.x, o.y, o.z, p)) { o.copy(p); burst(g); return; } // duvara çarpan orada patlar
    g.mesh.rotation.x += dt * 9; g.mesh.rotation.z += dt * 6;
    if (o.y > groundY(o.x, o.z) + 0.06 || g.v.y > 0) return;
    o.y = groundY(o.x, o.z) + 0.06; g.landed = true;
    audio.impact('metal', pan(o.x, o.z, player));
    if (g.ours) burst(g); // oyuncununkinin süresi yolda doldu
  }
  function burst(g) { g.on = g.mesh.visible = false; onBlast(p.copy(g.mesh.position), 'grenade', g.ours); }

  /** Oyuncunun elinin altındaki bomba */
  const reach = (player) => grenades.find((g) => g.on && g.landed && !g.ours && Math.hypot(g.mesh.position.x - player.x, g.mesh.position.z - (player.z ?? 0)) < 1.9) ?? null;

  function update(dt, time, player) {
    for (const d of [...drones]) updateDrone(d, dt, time, player);
    for (const f of [...falling]) {
      const { bomb } = f.body;
      f.v += 9.8 * dt;
      const onRoof = blocked(f.x, f.y, f.z, f.x, f.y - f.v * dt, f.z, p);
      f.y = onRoof ? p.y : f.y - f.v * dt;
      bomb.visible = true; bomb.position.set(f.x, f.y, f.z);
      if (onRoof || f.y <= groundY(f.x, f.z) + 0.12) {
        falling.splice(falling.indexOf(f), 1); bomb.visible = false; if (!drones.some((d) => d.body === f.body)) f.body.busy = false;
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

  /** Mermi yolunun drona değdiği oran; trace() hedefi biçiminde. */
  function strike(d, a, b) {
    if (d.phase === 'fall') return null;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const t = ((d.x - a.x) * dx + (d.y - a.y) * dy + (d.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz);
    if (t <= 0 || t >= 1) return null;
    return Math.hypot(a.x + dx * t - d.x, a.y + dy * t - d.y, a.z + dz * t - d.z) < HIT_RADIUS ? { part: 'drone', t } : null;
  }

  return {
    sendDrone, shell, toss, reach, update, shells, grenades, drones,
    /** İlk dron: aynı anda tek dronlu eski harita bunu kullanır. */
    get drone() { return drones[0] ?? null; },
    get free() { return grenades.filter((g) => g.on && !g.ours).length < 1; },
    drop(g) { g.on = g.mesh.visible = false; },
    hitTest: (a, b) => (drones[0] ? strike(drones[0], a, b) : null),
    /** true: düştü */
    hit(damage = 1, d = drones[0]) {
      d.hp -= damage;
      if (d.hp > 0) { d.vy = 1.2; return false; }
      d.phase = 'fall'; d.vx *= 0.5; d.vz *= 0.5; d.vy = 0.5;
      return true;
    },
    /** Yönü gösterilecek tehlikeler: fn(x, y, z, urgency) */
    warn(fn) {
      for (const s of shells) if (s.heard) fn(s.x, groundY(s.x, s.z), s.z, 1 - s.timer / WHISTLE);
      for (const g of grenades) if (g.on && g.landed && !g.ours) fn(g.mesh.position.x, g.mesh.position.y + 0.15, g.mesh.position.z, 1 - g.fuse / FUSE);
      for (const f of falling) fn(f.x, f.y, f.z, 1);
      for (const d of drones) if (d.phase === 'dive' || d.lock > 0) fn(d.x, d.y, d.z, d.kind === 'scout' ? 0.4 : 0.9); // en acil olan önce: ekrandaki ok sayısı sınırlı
      for (const d of drones) if (!(d.lock > 0) && (d.phase === 'hunt' || d.phase === 'look')) fn(d.x, d.y, d.z, 0.2);
    },
    clear() {
      falling.length = shells.length = 0;
      for (const d of [...drones]) endDrone(d);
      for (const k of pool) k.busy = false;
      for (const g of grenades) g.on = false;
      for (const o of all) o.visible = false;
    },
  };
}
