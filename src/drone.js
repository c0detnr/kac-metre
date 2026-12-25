// Oyuncunun FPV dronu: uçuş, pil ve sinyal. Saf; testi drone.test.js.
import { clamp, lerp } from './rules.js';

export const FPV = { start: 1, max: 2, every: 8, prep: 1.8, back: 1.2, battery: 20, hp: 2 }; // every: bu kadar öldürmede bir yeni dron
const SPEED = [7, 13, 20]; // S, serbest, W (m/sn)
const RISE = 2.2, CEILING = 15; // kalkışta dikine çıkış; en çok yükseklik (m)
const RANGE = [55, 95]; // sinyalin zayıflamaya başladığı ve bittiği uzaklık (m)
const WALLED = 0.35, CUT = 0.2; // arada duvar varken kayıp; bunun altında yayın kopar
const SIZE = 0.18;

/** from: kalktığı yer. Dönen nesne aynı zamanda düşmanın hedefidir: x, y, z, state, dead. */
export function createFlight({ space, groundY, bounds, from, yaw }) {
  const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
  let vx = 0, vy = 0, vz = 0, wall = 0, jolt = 0, up = RISE;
  const self = {
    x: from.x, y: from.y, z: from.z, yaw, pitch: 0, roll: 0, speed: 0, battery: FPV.battery, signal: 1, hp: FPV.hp, state: 'air', dead: false,
    get rising() { return up > 0; },
    /** Mermi yedi: görüntü sarsılır; true: düştü. */
    hurt(damage = 1) { self.hp -= damage; jolt = 0.45; return self.hp <= 0; },
    /** turn, tilt: bakış farkı (radyan) · gas: -1..1 · body: pilotun yeri. Dönüş: null | 'hit' (çarptı) | 'lost' (yayın koptu) */
    update(dt, turn, tilt, gas, body) {
      self.yaw += turn; self.pitch = clamp(self.pitch + tilt, -1.25, 0.9);
      self.roll += (clamp(turn / dt * 0.2, -0.65, 0.65) - self.roll) * (1 - Math.exp(-7 * dt));
      self.battery -= dt; jolt = Math.max(0, jolt - dt);
      const flat = Math.cos(self.pitch), k = 1 - Math.exp(-(up > 0 ? 9 : 4.5) * dt);
      const goal = up > 0 ? 0 : gas < 0 ? lerp(SPEED[1], SPEED[0], -gas) : lerp(SPEED[1], SPEED[2], gas);
      vx += (Math.sin(self.yaw) * flat * goal - vx) * k;
      vz += (-Math.cos(self.yaw) * flat * goal - vz) * k;
      vy += ((up > 0 ? 3.8 : Math.sin(self.pitch) * goal) - vy) * k;
      self.speed = Math.hypot(vx, vy, vz);
      let dx = vx * dt, dy = vy * dt, dz = vz * dt;
      const floor = groundY(self.x + dx, self.z + dz);
      if (self.y + dy > floor + CEILING) dy = Math.min(dy, Math.max(-6 * dt, floor + CEILING - self.y));
      // Gövde payı kadar ileri bakılır: burnu duvara girmeden çarpar
      const reach = 1 + SIZE / Math.max(1e-3, Math.hypot(dx, dy, dz));
      a.x = self.x; a.y = self.y; a.z = self.z;
      b.x = a.x + dx * reach; b.y = a.y + dy * reach; b.z = a.z + dz * reach;
      const hit = space.raycast(a, b, { covers: true });
      if (hit && up > 0) { up = 0; vy = 0; return null; } // tavan altında kalktı
      if (hit) {
        const t = Math.max(0, hit.t - 0.05);
        self.x += (b.x - a.x) * t; self.y += (b.y - a.y) * t; self.z += (b.z - a.z) * t;
        return 'hit';
      }
      self.x += dx; self.y += dy; self.z += dz;
      if (up > 0) up -= dy;
      else if (self.y < floor + SIZE) { self.y = floor + SIZE; return 'hit'; }

      a.x = body.x; a.y = body.y + 1.1; a.z = body.z; b.x = self.x; b.y = self.y; b.z = self.z;
      wall += ((space.raycast(a, b) ? 1 : 0) - wall) * (1 - Math.exp(-3 * dt));
      const far = clamp((Math.hypot(self.x - body.x, self.z - body.z) - RANGE[0]) / (RANGE[1] - RANGE[0]), 0, 1);
      const edge = clamp(Math.min(self.x - bounds.x0, bounds.x1 - self.x, self.z - bounds.z0, bounds.z1 - self.z) / 6, 0, 1); // haritanın ucu görünmesin
      const weak = clamp(1 - self.battery / 3, 0, 1);
      self.signal = clamp((1 - far - WALLED * wall - 0.4 * weak) * edge - jolt, 0.05, 1);
      return self.battery <= 0 || (self.signal < CUT && !jolt) ? 'lost' : null;
    },
  };
  return self;
}
