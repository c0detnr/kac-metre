// Sürülen tank: hareket, çarpma, kule ve model. Oyuna bağlayan yer roam.js; testi tank.test.js.
// models/tank.glb'yi tools/tank.py üretir. Burun -z; yaw + sağa döner.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// hız m/sn, dönüş rad/sn · climb: bundan alçak katının üstünden geçer (m) · hp: top mermisi ya da dron 3 götürür · load: mermi sürme (sn)
export const TANK = { hw: 1.9, hd: 3.6, top: 2.5, forward: 10, back: 4.5, pull: 3.4, brake: 9, turn: 0.95, climb: 1.42, hp: 9, load: 3, traverse: 1.3, lift: 0.7, low: -0.16, high: 0.35 };
const TURRET = [0, 1.545, -0.405], GUN = [0, 0.54, -1.089], MUZZLE = [0, 0, -4.928]; // tools/tank.py MERKEZ satırı
const TREAD = 1.395, WHEEL = 0.42, LINK = 0.198; // paletin eksene uzaklığı, teker yarıçapı, bir baklanın boyu (m)
const STATIONS = [-2.8, -1.4, 0, 1.4, 2.8], SPAN = 2 * STATIONS.reduce((n, f) => n + f * f, 0); // zemine bakılan yerler, öne doğru
const SINK = 0.5; // ezilen engelin boyundan geriye kalan
const STEEP = 0.8; // eğim (tanjant)
const PAINT = 0x86887a; // çöl boyası bu havada parlar: çamurlu zeytine çekilir
const EPS = 1e-4;
const { clamp, damp } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (v, goal, step) => v + clamp(goal - v, -step, step);
const p = new THREE.Vector3(), q = new THREE.Vector3(), ray = new THREE.Ray();
const shell = new THREE.Box3(new THREE.Vector3(-TANK.hw, 0.2, -TANK.hd), new THREE.Vector3(TANK.hw, TANK.top, TANK.hd));

/** crush(katı): eriyen siper ya da eşya ezildi, dünyadan kalkmalı · onBump(hız): sert çarptı. */
export function createTank({ space, groundY, bounds, loaded = () => true, crush = () => {}, onBump = () => {} }) {
  const group = new THREE.Group(), turret = new THREE.Object3D(), gun = new THREE.Object3D(), muzzle = new THREE.Object3D();
  group.rotation.order = 'YXZ';
  turret.position.set(...TURRET); gun.position.set(...GUN); muzzle.position.set(...MUZZLE);
  group.add(turret); turret.add(gun); gun.add(muzzle);
  const around = [], low = [], at = { x: 0, z: 0 };
  let outX = 0, outZ = 0, spin = 0, lean = 0, solid = null;

  /** Gövde bir katıya ne kadar girdi; çıkış yönü outX, outZ. Ayırıcı eksen dört kenar yönünden biridir. */
  function depth(s, x, z, yaw, hw = TANK.hw, hd = TANK.hd) {
    const c = Math.cos(yaw), n = Math.sin(yaw), sc = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0), dx = x - s.x, dz = z - s.z;
    let least = Infinity;
    for (let k = 0; k < 4; k++) {
      const ax = k === 0 ? c : k === 1 ? -n : k === 2 ? sc : sn, az = k === 0 ? n : k === 1 ? c : k === 2 ? -sn : sc;
      const off = dx * ax + dz * az;
      const over = hw * Math.abs(c * ax + n * az) + hd * Math.abs(c * az - n * ax) + s.hw * Math.abs(sc * ax - sn * az) + s.hd * Math.abs(sn * ax + sc * az) - Math.abs(off);
      if (over <= 0) return 0;
      if (over < least) { least = over; outX = off < 0 ? -ax : ax; outZ = off < 0 ? -az : az; }
    }
    return least;
  }
  const passes = (s, floor) => s.y0 >= floor + TANK.top || s.y1 <= floor + 0.05;
  /** Durduran engel: su, duvar, büyük enkaz. Alçak olanın üstünden geçilir, eriyen siper ezilir. */
  const hard = (s, floor) => !passes(s, floor) && (s.material === 'water' || (!s.cover && s.y1 - floor > TANK.climb));
  const reach = (x, z, r = 4.2) => space.near(x, z, r, around);

  function deepest(x, z, yaw) {
    const floor = groundY(x, z);
    let most = 0, ux = 0, uz = 0;
    for (const s of reach(x, z)) {
      if (!hard(s, floor)) continue;
      const d = depth(s, x, z, yaw);
      if (d > most) { most = d; ux = outX; uz = outZ; }
    }
    outX = ux; outZ = uz;
    return most;
  }
  /** Yeni duruş sığıyor mu; duvara sürtüneni kenara iter ve yerini at'e yazar. */
  function fits(x, z, yaw) {
    at.x = x; at.z = z;
    for (let i = 0; i < 5; i++) {
      const d = deepest(at.x, at.z, yaw);
      if (d < EPS) return inside(at.x, at.z) && Math.hypot(at.x - x, at.z - z) < 0.6 && gentle(at.x, at.z, yaw);
      at.x += outX * (d + EPS); at.z += outZ * (d + EPS);
    }
    return false;
  }
  const inside = (x, z) => loaded(x, z) && x > bounds.x0 + TANK.hd && x < bounds.x1 - TANK.hd && z > bounds.z0 + TANK.hd && z < bounds.z1 - TANK.hd;

  /** Paletlerin bastığı yüzey: orta yükseklik, öne ve sağa eğim. */
  const bed = { y: 0, rise: 0, side: 0 };
  function feel(x, z, yaw) {
    const c = Math.cos(yaw), n = Math.sin(yaw);
    bed.y = bed.rise = bed.side = 0;
    for (const u of [-TREAD, TREAD]) for (const f of STATIONS) {
      const px = x + n * f + c * u, pz = z - c * f + n * u;
      let h = groundY(px, pz), top = 0;
      for (const s of low) {
        const sc = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0), dx = px - s.x, dz = pz - s.z;
        if (Math.abs(dx * sc - dz * sn) < s.hw && Math.abs(dx * sn + dz * sc) < s.hd) top = Math.max(top, (s.y1 - h) * SINK);
      }
      h += top;
      bed.y += h / 10; bed.rise += h * f / SPAN; bed.side += h * u / (10 * TREAD * TREAD);
    }
    return bed;
  }
  function gentle(x, z, yaw) {
    low.length = 0;
    const { rise, side } = feel(x, z, yaw), steep = Math.max(Math.abs(rise), Math.abs(side));
    return steep < STEEP || steep < Math.max(Math.abs(Math.tan(self.pitch)), Math.abs(Math.tan(self.roll)));
  }
  /** Ezilecekleri ezer, üstüne çıkılanları low'a toplar. */
  function roll() {
    const floor = groundY(self.x, self.z), pressed = [];
    low.length = 0;
    for (const s of reach(self.x, self.z)) {
      if (passes(s, floor) || !depth(s, self.x, self.z, self.yaw)) continue;
      if (s.cover) pressed.push(s); else if (!hard(s, floor)) low.push(s);
    }
    for (const s of pressed) { self.speed *= 0.8; crush(s); }
  }
  function pose() {
    group.position.set(self.x, self.y, self.z); group.rotation.set(self.pitch + lean, -self.yaw, self.roll);
    turret.rotation.y = -self.turret; gun.rotation.x = self.gun;
    group.updateMatrixWorld(true);
  }

  const self = {
    group, turretNode: turret, gunNode: gun, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, turn: 0, turret: 0, gun: 0, steady: false,
    load: 0, recoil: 0, hp: TANK.hp, wreck: false, placed: false, travel: [0, 0], // travel: sol ve sağ paletin aldığı yol (m)
    /** gas, steer: -1..1 */
    drive(dt, gas, steer) {
      const was = self.speed, goal = gas > 0 ? TANK.forward : gas < 0 ? -TANK.back : 0;
      self.speed = toward(was, goal, (goal * was < 0 || !goal ? TANK.brake : TANK.pull) * dt);
      spin = damp(spin, steer * TANK.turn * (1 - 0.35 * Math.abs(self.speed) / TANK.forward), 5, dt);
      const { x, z } = self, yaw = self.yaw + spin * dt, dx = Math.sin(yaw) * self.speed * dt, dz = -Math.cos(yaw) * self.speed * dt;
      if (Math.abs(self.speed) > 0.01 || Math.abs(spin) > 0.002) {
        if (fits(x + dx, z + dz, yaw)) self.yaw = yaw;
        else if (fits(x + dx, z + dz, self.yaw)) spin = 0;
        else if (fits(x, z, yaw)) { self.yaw = yaw; self.speed = 0; }
        else { at.x = x; at.z = z; self.speed = spin = 0; }
        self.x = at.x; self.z = at.z;
        const real = ((self.x - x) * Math.sin(self.yaw) - (self.z - z) * Math.cos(self.yaw)) / dt;
        if (Math.abs(real) < Math.abs(self.speed) * 0.8) self.speed = real;
        if (Math.abs(was) - Math.abs(self.speed) > 2.5) onBump(Math.abs(was));
        roll();
      }
      self.turn = spin;
      self.travel[0] += (self.speed + spin * TREAD) * dt; self.travel[1] += (self.speed - spin * TREAD) * dt;
      const { y, rise, side } = feel(self.x, self.z, self.yaw), k = 1 - Math.exp(-9 * dt);
      self.y += (y - self.y) * k; self.pitch += (Math.atan(rise) - self.pitch) * k; self.roll += (Math.atan(side) - self.roll) * k;
      lean = damp(lean, clamp((self.speed - was) / dt * 0.007, -0.05, 0.05) + self.recoil * 0.035 * Math.cos(self.turret), 7, dt);
      self.load = Math.max(0, self.load - dt); self.recoil = damp(self.recoil, 0, 4.5, dt);
      pose();
    },
    /** Kule ve namlu hedefe döner; steady: namlu oraya bakıyor. */
    aimAt(target, dt) {
      group.worldToLocal(p.copy(target)).sub(turret.position);
      const side = wrap(Math.atan2(p.x, -p.z) - self.turret), rise = clamp(Math.atan2(p.y - GUN[1], Math.max(0.5, Math.hypot(p.x, p.z) + GUN[2])), TANK.low, TANK.high);
      self.turret = wrap(self.turret + clamp(side, -TANK.traverse * dt, TANK.traverse * dt));
      self.gun = toward(self.gun, rise, TANK.lift * dt);
      self.steady = Math.abs(side) < 0.02 && Math.abs(self.gun - rise) < 0.012;
      pose();
    },
    /** Namlu ucu ve yönü. */
    muzzle(out, dir) { muzzle.getWorldPosition(out); return dir.set(0, 0, -1).transformDirection(muzzle.matrixWorld); },
    fire() { self.load = TANK.load; self.recoil = 1; },
    /** Gövdeye uzaklık; içerideyse eksi. */
    gap(x, z) {
      const c = Math.cos(self.yaw), n = Math.sin(self.yaw), dx = x - self.x, dz = z - self.z;
      return Math.max(Math.abs(dx * c + dz * n) - TANK.hw, Math.abs(dz * c - dx * n) - TANK.hd);
    },
    /** Mermi yolu gövdeye değdi mi: trace() hedefi biçiminde. */
    hitTest(a, b) {
      group.worldToLocal(p.copy(a)); group.worldToLocal(q.copy(b));
      const length = p.distanceTo(q);
      ray.origin.copy(p); ray.direction.copy(q).sub(p).normalize();
      if (!ray.intersectBox(shell, q)) return null;
      const t = shell.containsPoint(p) ? 0 : p.distanceTo(q) / length;
      return t <= 1 ? { part: 'hull', t } : null;
    },
    /** Boşken katıdır: arkasına saklanılır, mermi geçmez. Sürülürken katı kalkar, yoksa kendi yolunu keser. */
    park(on) {
      if (solid) space.remove(solid);
      solid = on ? { x: self.x, z: self.z, hw: TANK.hw, hd: TANK.hd, rot: -self.yaw, y0: self.y - 0.5, y1: self.y + TANK.top - 0.2, material: 'metal' } : null;
      if (solid) space.add(solid);
      if (on) self.speed = self.turn = spin = 0;
    },
    /** İnilecek boş yer: yanlar, arka, ön. */
    exit(radius) {
      const c = Math.cos(self.yaw), n = Math.sin(self.yaw);
      p.set(self.x, self.y + 1, self.z);
      for (const [u, f] of [[-2.5, 0.6], [2.5, 0.6], [-2.5, -2], [2.5, -2], [0, -4.3], [-2.5, 2.6], [2.5, 2.6], [0, 4.3]]) {
        const x = self.x + n * f + c * u, z = self.z - c * f + n * u, y = groundY(x, z);
        if (space.open(x, z, radius, y) && Math.abs(y - self.y) < 1.3 && !space.raycast(p, q.set(x, y + 1, z))) return { x, z };
      }
      return null;
    },
    /** near'dan range kadar uzakta, önü arkası açık düz bir yere yerleşir. ok(x, z, yaw): haritanın kendi koşulu. */
    settle(near, range, ok = () => true, rnd = Math.random) {
      for (let i = 0; i < 500; i++) {
        const a = rnd() * Math.PI * 2, d = range[0] + rnd() * (range[1] - range[0]), x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d, yaw = rnd() * Math.PI * 2;
        if (!inside(x, z)) continue;
        const room = i < 350 ? 6.5 : TANK.hd + 0.3, floor = groundY(x, z);
        if (reach(x, z, room + 1).some((s) => !passes(s, floor) && depth(s, x, z, yaw, TANK.hw + 0.25, room))) continue;
        low.length = 0;
        const { y, rise, side } = feel(x, z, yaw);
        if (Math.abs(rise) > 0.12 || Math.abs(side) > 0.12 || !ok(x, z, yaw)) continue;
        Object.assign(self, { x, y, z, yaw, pitch: Math.atan(rise), roll: Math.atan(side), turret: 0, gun: 0, load: 0, recoil: 0, hp: TANK.hp, wreck: false, placed: true });
        lean = 0; self.park(true); pose();
        return true;
      }
      return self.placed;
    },
  };
  return self;
}

let model; // bütün tanklar aynı dosyadan giyinir
/** Görünüm: tank'ın düğümlerine takılır, sync() her karede. Model açılmazsa ready false verir. */
export function dressTank(tank) {
  const slide = [], matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), axis = new THREE.Vector3(1, 0, 0), about = new THREE.Vector3(0, 1, 0), half = new THREE.Quaternion();
  let wheels = null, gun = null, paint = null;
  model ??= new GLTFLoader().loadAsync(new URL('../models/tank.glb', import.meta.url).href);
  const ready = model.then((file) => {
    const scene = file.scene.clone(), part = (name) => { const o = scene.getObjectByName(name); o.removeFromParent(); return o; };
    gun = part('Gun');
    const wheel = part('Wheel'), turret = part('Turret'), hull = part('Hull');
    for (const c of [...gun.children]) c.removeFromParent();
    for (const o of [gun, turret, hull]) { o.position.set(0, 0, 0); o.castShadow = o.receiveShadow = true; }
    paint = hull.material = turret.material = gun.material = hull.material.clone(); // yanan tank ötekileri karartmasın
    paint.aoMapIntensity = 0.35; // gölge kaynakta ters yüzlerle pişmiş, gövde üstünü karartıyor
    // grimy kullanılmaz: kiri dünyaya bağlıdır, yürüyen gövdede kayar
    wheels = new THREE.InstancedMesh(wheel.geometry, paint, 14);
    wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage); wheels.frustumCulled = false; wheels.castShadow = true;
    tank.group.add(hull, wheels); tank.turretNode.add(turret); tank.gunNode.add(gun);
    for (const name of ['TrackL', 'TrackR']) {
      const belt = part(name), map = tread();
      belt.material = new THREE.MeshStandardMaterial({ map, roughness: 0.7, metalness: 0.35 });
      belt.castShadow = belt.receiveShadow = true;
      slide.push(map); tank.group.add(belt);
    }
    sync();
    return true;
  }, (e) => { console.warn('Tank modeli açılamadı:', e); return false; });

  function sync() {
    if (!wheels) return;
    gun.position.z = 0.42 * tank.recoil ** 2;
    paint.color.set(tank.wreck ? 0x1c1a18 : PAINT);
    for (let side = 0; side < 2; side++) {
      const x = side ? TREAD : -TREAD, roll = tank.travel[side] / WHEEL;
      slide[side].offset.y = -tank.travel[side] / LINK % 1; // altta V arkaya artar: ileri giderken bakla yere göre durur
      half.setFromAxisAngle(about, side ? 0 : Math.PI); // dış yüzü iki yanda da dışarı bakar
      for (let k = 0; k < 7; k++) {
        turn.setFromAxisAngle(axis, -roll).multiply(half);
        wheels.setMatrixAt(side * 7 + k, matrix.compose(p.set(x, 0.465, (k - 3) * 0.756), turn, one));
      }
    }
    wheels.instanceMatrix.needsUpdate = true;
  }
  return { ready, sync };
}

/** Palet baklası: koyu aralık, aşınmış tırnak. */
function tread() {
  const data = new Uint8Array(4 * 16);
  for (let i = 0; i < 16; i++) { const v = i < 4 ? 14 : i < 7 ? 92 : 50; data.set([v, v * 0.96, v * 0.9, 255], i * 4); }
  const map = new THREE.DataTexture(data, 1, 16);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true;
  map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;
  return map;
}
