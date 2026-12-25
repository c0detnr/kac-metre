// Atlayıcının fiziği: serbest düşüş, paraşütün açılması ve ipin ucundaki sarkaç. Saf; testi drop.test.js.
// İki cisim: kubbe (hafif, havaya tutunur) ve beden (ağır). Aralarında uzamayan ama gevşeyebilen ip var. Salınım, açılış darbesi ve dönüşte savrulma bundan doğar.
import { clamp, lerp } from './rules.js';

export const AIR = {
  g: 9.81, terminal: 46, plunge: 62, // karın üstü ve baş aşağı düşüşte son hız (m/sn)
  carve: 13, // düşerken yana kayma (m/sn)
  rope: 7.4, // harnesten kubbenin ortasına (m)
  sink: 6.2, glide: [3.5, 8.5, 12.5], // dolu kubbeyle iniş; S, serbest, W ile yatay hız (m/sn)
  stretch: .5, fill: .95, // iplerin gerilmesi, kubbenin dolması (sn)
  brake: 1.9, // frenin tutma süresi (sn), sonrası kubbe söner
};
const MASS = .16; // kubbe / beden (üstündeki havayla)
const STEP = 1 / 240;

export function createRig() {
  const r = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, // beden (omuz)
    cx: 0, cy: 0, cz: 0, ux: 0, uy: 0, uz: 0, // kubbe ve hızı
    open: false, time: 0, fill: 0, puff: 0, rope: 0, // fill: dolma (0..1, dolunca biraz aşıp geri gelir) · puff: hızı
    yaw: 0, turn: 0, brake: 0, breath: 1, // breath: frende kalan güç
    load: 1, // ipteki yük (g)
  };
  r.start = (o) => Object.assign(r, { open: false, time: 0, fill: 0, puff: 0, rope: 0, turn: 0, brake: 0, breath: 1, load: 0 }, o);
  r.deploy = () => {
    if (r.open) return;
    const v = Math.hypot(r.vx, r.vy, r.vz) || 1;
    r.open = true; r.time = 0; r.rope = 1.2;
    r.cx = r.x - r.vx / v * 1.2; r.cy = r.y - r.vy / v * 1.2; r.cz = r.z - r.vz / v * 1.2;
    r.ux = r.vx; r.uy = r.vy; r.uz = r.vz;
  };
  /** Patlama ya da rüzgâr: bedene ve kubbeye hız ekler. */
  r.gust = (x, y, z) => { r.vx += x * .5; r.vy += y * .5; r.vz += z * .5; if (r.open) { r.ux += x; r.uy += y; r.uz += z; } };

  function falling(dt, i) {
    const last = i.dive ? AIR.plunge : AIR.terminal, sin = Math.sin(i.yaw), cos = Math.cos(i.yaw), k = 1 - Math.exp(-1.1 * dt);
    r.vy += (-AIR.g + AIR.g * (r.vy / last) ** 2 * (r.vy < 0 ? 1 : -1)) * dt;
    const f = (i.gas * .8 + .3) * AIR.carve * (i.dive ? 1.3 : 1), s = i.side * AIR.carve * .8;
    r.vx += (sin * f + cos * s - r.vx) * k; r.vz += (-cos * f + sin * s - r.vz) * k;
    r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
  }

  function hanging(dt, i) {
    r.time += dt;
    r.rope = lerp(1.2, AIR.rope, Math.min(1, r.time / AIR.stretch) ** .7);
    // Dolma bir yaydır: aşar, nefes alır, oturur
    const goal = r.time > AIR.stretch ? 1 : 0, w = 3.4 / AIR.fill;
    r.puff += ((goal - r.fill) * w * w - 2 * .5 * w * r.puff) * dt; r.fill = Math.max(0, r.fill + r.puff * dt);
    // Kumanda ipleri: kubbe bakışa döner, dönüş hızı ağır ağır oturur
    const off = Math.atan2(Math.sin(i.yaw - r.yaw), Math.cos(i.yaw - r.yaw)), want = clamp(off * 1.9, -1.25, 1.25) * Math.min(1, r.fill);
    r.turn += (want - r.turn) * (1 - Math.exp(-3.2 * dt)); r.yaw += r.turn * dt;
    r.breath = clamp(r.breath + (i.brake ? -dt / AIR.brake : dt * .35), 0, 1);
    r.brake += ((i.brake && r.breath > 0 ? 1 : 0) - r.brake) * (1 - Math.exp(-7 * dt));

    // Hava: kubbe, süzülme rüzgârına göre hızının karesiyle tutunur
    const area = r.fill * r.fill * (1 + 1.7 * r.brake) / (i.dive ? 2.9 : 1) * (1 - .3 * Math.min(1, Math.abs(r.turn) / 1.25)) + .012;
    const hold = (1 + MASS) * AIR.g / AIR.sink ** 2 * area;
    let gx, gz;
    if (i.goal) { gx = i.goal.x; gz = i.goal.z; } else { const g = AIR.glide, v = (i.gas < 0 ? lerp(g[1], g[0], -i.gas) : lerp(g[1], g[2], i.gas)) * (1 - .65 * r.brake); gx = Math.sin(r.yaw) * v; gz = -Math.cos(r.yaw) * v; }
    const full = Math.min(1, r.fill); gx *= full; gz *= full;
    const ax = r.ux - gx, az = r.uz - gz, k = 1 / (1 + hold * Math.hypot(ax, r.uy, az) * dt / MASS);
    r.ux = gx + ax * k; r.uz = gz + az * k; r.uy = r.uy * k - AIR.g * dt;
    r.vy -= AIR.g * dt;
    const d = Math.exp(-(.22 + .5 * r.brake) * dt); r.vx = gx + (r.vx - gx) * d; r.vz = gz + (r.vz - gz) * d; // bedenin kendi direnci salınımı söndürür
    r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.cx += r.ux * dt; r.cy += r.uy * dt; r.cz += r.uz * dt;
    // İp: yalnız gerginken çeker
    const nx = r.cx - r.x, ny = r.cy - r.y, nz = r.cz - r.z, l = Math.hypot(nx, ny, nz) || 1, over = l - r.rope;
    let pull = 0;
    if (over > 0) {
      const a = nx / l, b = ny / l, c = nz / l, mb = MASS / (1 + MASS), mc = 1 / (1 + MASS); // hafif olan daha çok yer değiştirir
      r.x += a * over * mb; r.y += b * over * mb; r.z += c * over * mb; r.cx -= a * over * mc; r.cy -= b * over * mc; r.cz -= c * over * mc;
      const apart = (r.ux - r.vx) * a + (r.uy - r.vy) * b + (r.uz - r.vz) * c - (r.time < AIR.stretch ? (AIR.rope - 1.2) / AIR.stretch : 0);
      if (apart > 0) { pull = apart * mb; r.vx += a * pull; r.vy += b * pull; r.vz += c * pull; r.ux -= a * apart * mc; r.uy -= b * apart * mc; r.uz -= c * apart * mc; }
    }
    r.load += (pull / dt / AIR.g - r.load) * (1 - Math.exp(-30 * dt));
  }

  /** input: { yaw, side, gas, dive, brake, goal } · goal: yere yakınken istenen yatay hız {x, z} */
  r.update = (dt, input) => { const n = Math.max(1, Math.ceil(dt / STEP)); for (let k = 0; k < n; k++) (r.open ? hanging : falling)(dt / n, input); };
  return r;
}
