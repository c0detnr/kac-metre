// Pusuya düşmüş konvoy: çatlak otoyol, yan yollar, hendek, üst geçit, ufukta yanan kasaba. Sözleşme: docs/MIMARI.md "Haritalar".
import { deformGround } from './craters.js';
import * as THREE from 'three';
import { mudMaterial, noiseTexture } from './shaders.js';

const X0 = -72, X1 = 208, TAU = Math.PI * 2, PI = Math.PI;
const { lerp, smoothstep, clamp } = THREE.MathUtils;

const COVERS = [
  [0, 2.0, 1.2, 'metal'], [8.3, 2.2, 1.15, 'concrete'], [16.1, 1.8, 1.2, 'sandbag'], [24.4, 2.1, 1.25, 'metal'], [32.2, 2.3, 1.15, 'concrete'],
  [40.5, 1.9, 1.2, 'metal'], [48.3, 2.2, 1.2, 'concrete'], [56.1, 1.9, 1.2, 'sandbag'], [64, 2.3, 1.2, 'concrete'], [72.2, 2.0, 1.25, 'metal'],
  [80.4, 2.2, 1.15, 'concrete'], [88.1, 1.8, 1.2, 'metal'], [96.5, 2.4, 1.2, 'concrete'], [104.3, 2.0, 1.2, 'sandbag'], [112.4, 2.2, 1.25, 'metal'],
  [120.2, 2.3, 1.15, 'concrete'], [128.5, 1.9, 1.2, 'metal'],
];
const START = 64;

// Yollar bakışa ~25° çapraz gider. u = x - roadOff(z): yola dik konum; aynı işlev zemin shader'ında da var.
const roadOff = (z) => -0.45 * z + 4 * Math.sin(-z * 0.045);
const roadTilt = (z) => Math.atan(0.45 + 0.18 * Math.cos(-z * 0.045)); // yolun -z ile açısı
const alongRoad = (z) => PI / 2 - roadTilt(z); // yerel +x'i yolun derinine çeviren dönüş
// u, yarı genişlik, orta çizgi
const ROADS = [[-26, 4, 1], [12, 4, 1], [50, 5.2, 1], [63.4, 5.2, 1], [92, 3.8, 0], [120, 4.4, 1], [158, 4, 1]];
const MEDIAN = 56.7;
const CRATERS = [[20, -17, 2.4], [45, -9.5, 1.9], [59, -23, 2.6], [83, -12, 2.2], [106, -26, 2.8], [122, -10, 1.8], [36, -34, 2.6], [78, -37, 2.8]];

// Her yerleştirme aynı tohumdan: oyuncu yeri tanır.
let state = 11;
const rnd = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const range = (a, b) => a + (b - a) * rnd();
const jit = (a) => (rnd() - 0.5) * 2 * a;
const pick = (list) => list[Math.floor(rnd() * list.length)];

/** En yakın yolun kenarına uzaklık; asfaltın içinde eksi. */
function roadEdge(x, z) {
  const u = x - roadOff(z);
  let best = Infinity;
  for (const [c, half] of ROADS) best = Math.min(best, Math.abs(u - c) - half);
  return best;
}

const lumps = (x, z) => Math.sin(x * 0.55 + z * 0.33) * Math.sin(z * 0.62 - x * 0.21) * 0.5 + Math.sin(x * 1.4 - z * 1.2 + 2) * 0.16 + Math.sin(x * 0.24 + 4) * Math.sin(z * 0.2 + 1) * 0.5;
const DITCH = 2.1; // hendeğin yol kenarından uzaklığı

function groundY(x, z = 0) {
  const depth = smoothstep(-z, 3, 9), edge = roadEdge(x, z), verge = smoothstep(edge, 0, 1.3);
  let h = 0.09 * Math.sin(x * 0.17) + 0.04 * Math.sin(x * 0.43 + 1);
  const median = 1 - smoothstep(Math.abs(x - roadOff(z) - MEDIAN), 1.4, 2.2);
  h += verge * (1 - median) * (0.018 * Math.sin(x * 1.7 + z * 2.1) + depth * (lumps(x, z) * 0.26 - 0.08 - 0.40 * Math.exp(-(((edge - DITCH) / 0.95) ** 2))));
  h += smoothstep(-z, 16, 75) * 2.4 - smoothstep(z, 4, 14) * 0.4;
  for (const [cx, cz, r] of CRATERS) {
    const k = Math.hypot(x - cx, z - cz) / r;
    if (k < 1.7) h += 0.13 * Math.exp(-((k - 1.05) ** 2) * 14) - 0.5 * smoothstep(1 - k, 0, 0.8);
  }
  return h;
}

// --- patlama zincirleri ---
// V: araç, C: sandık, B: varil. Aralar game.js'teki tutuşma yarıçaplarının (araç 4.9, sandık 4.2, varil 3.6 m) altında; dev/convoy.html denetler.
function chain(u, z, pattern, side) {
  const out = [];
  let last = '';
  for (const key of pattern) {
    if (last) z -= (key + last === 'CV' || key + last === 'VC' ? 3.95 : 3.1) * Math.cos(roadTilt(z));
    const lateral = key === 'B' ? 1.5 * side : key === 'V' ? jit(0.35) : 0, a = alongRoad(z);
    const x = u + roadOff(z) + lateral * Math.sin(a), at = z + lateral * Math.cos(a);
    out.push(key === 'V' ? { type: 'vehicle', x, z: at, rot: a + jit(0.16) + (rnd() < 0.15 ? PI : 0) } : { type: key === 'C' ? 'crate' : 'barrel', x, z: at, rot: rnd() * TAU });
    if (key === 'V') side = -side;
    last = key;
  }
  return out;
}
const buildChains = () => [
  chain(47.6, -14, 'VCVBBVBBVCV', 1), // ana yol, sol şerit
  chain(65.8, -15, 'VBBVBBVBBV', -1), // ana yol, sağ şerit
  chain(119, -14, 'VCVBBVBBV', 1),
  chain(11, -17, 'VBBVCV', -1),
  chain(92, -20, 'VBBVBBC', 1),
];

// --- görüş hattı ---
const SIGHT = 15;
function crosses([ax, ay, az, bx, by, bz], o, margin) {
  const dx = bx - ax, dz = bz - az, t = clamp(((o.x - ax) * dx + (o.z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(ax + dx * t - o.x, az + dz * t - o.z) < o.r + margin && ay + (by - ay) * t < o.top + 0.08;
}
const blocks = (line, o, margin) => o.z > line[5] + 0.3 && crosses(line, o, margin);
const buried = ([ax, ay, az, bx, by, bz]) => { for (let k = 0.04; k < 1; k += 0.012) if (groundY(lerp(ax, bx, k), lerp(az, bz, k)) + (k < 0.93 ? 0.1 : 0.03) > lerp(ay, by, k)) return true; return false; };
function sightLines(spot, reach = SIGHT) {
  const out = [], by = groundY(spot.x, spot.z) + Math.min(spot.h, 1.5);
  for (const [cx] of COVERS) if (Math.abs(cx - spot.x) <= reach) for (const dx of [0, 0.55]) out.push([cx + dx, groundY(cx) + 1.5, 0, spot.x, by, spot.z]);
  return out;
}
/** Doğru, aracın zemindeki dikdörtgenine giriyor mu? (araç bütün hatlardan yüksek) */
function throughVehicle([ax, , az, bx, , bz], v, grow = 0.1) {
  const c = Math.cos(v.rot), s = Math.sin(v.rot), px = ax - v.x, pz = az - v.z, dx = bx - ax, dz = bz - az;
  let t0 = 0, t1 = 1;
  for (const [a, d, half] of [[px * c - pz * s, dx * c - dz * s, 3.1 + grow], [px * s + pz * c, dx * s + dz * c, 1.1 + grow]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(a) > half) return false; continue; }
    t0 = Math.max(t0, Math.min((-half - a) / d, (half - a) / d)); t1 = Math.min(t1, Math.max((-half - a) / d, (half - a) / d));
  }
  return t0 <= t1;
}
const nearVehicle = (x, z, v, gap) => throughVehicle([x, 0, z, x, 0, z + 0.01], v, gap);

function placeEnemies(props) {
  const spots = [], cars = props.filter((p) => p.type === 'vehicle');
  const crowd = (x) => spots.filter((s) => Math.abs(s.x - x) < 5).length;
  const place = (roll, row, x, wild) => {
      let best = null, clear = -1;
      for (let tries = 0; tries < 260; tries++) {
        const spot = roll < 5 ? { w: range(1.7, 2.3), h: range(1.05, 1.25), material: 'metal' } : roll < 8 || tries > 150 ? { w: range(1.8, 2.3), h: range(0.95, 1.1), material: 'concrete' } : { w: 2.4, h: 0.6, material: null };
        spot.x = x + jit(wild + tries * 0.016);
        spot.z = row + jit(row < -12 ? 2.2 : 1);
        if (!spot.material) { // hendeğe oturt
          const u = spot.x - roadOff(spot.z);
          let ditch = Infinity;
          for (const [c, half] of ROADS) for (const s of [-1, 1]) { const d = c + s * (half + DITCH); if (Math.abs(d - MEDIAN) > 4 && Math.abs(d - u) < Math.abs(ditch - u)) ditch = d; }
          if (Math.abs(ditch - u) > 4.4) continue;
          spot.x = ditch + roadOff(spot.z);
        }
        if ([-4.9, -2.5, 0, 2.5, 4.9].some((d) => crowd(spot.x + d) > 5)) continue;
        if (props.some((p) => (p.type === 'vehicle' ? nearVehicle(spot.x, spot.z, p, 1.0) || nearVehicle(spot.x, spot.z - 0.8, p, 0.6) : Math.hypot(p.x - spot.x, p.z - spot.z) < 1.6))) continue;
        if (spots.some((s) => Math.hypot(s.x - spot.x, s.z - spot.z) < 3.1) || CRATERS.some(([x, z, r]) => Math.hypot(x - spot.x, z - spot.z) < r + 0.8)) continue;
        if (sightLines(spot).some(buried)) continue;
        // Araçlar perde olabilir ama düşman çoğu siperden görünmeli
        const lines = sightLines(spot, Math.min(13, -spot.z * 0.7)), open = lines.filter((l) => !cars.some((c) => throughVehicle(l, c))).length / lines.length;
        if (!(open <= clear)) { best = spot; clear = open; }
        if (!lines.length || open > 0.85) break;
      }
      if (best && !(clear < 0.5)) spots.push(best);
  };
  const ROWS = [-12, -20, -30, -42];
  ROWS.forEach((row, j) => { for (let i = 0; i < 23; i++) place((i * 7 + j * 3) % 10, row, -12 + (i + (j % 2) * 0.5) * 7, 1.8); }); // karışım sabit
  for (let x = 0; x <= COVERS.at(-1)[0]; x += 2.5) for (let k = 0; k < 8 && crowd(x) < 4; k++) place(k % 8, ROWS[(k + x) % 4 | 0], x, 3); // seyrek kalan aralıklar
  return spots;
}

// --- dokular ---
/** Asfalt verisi: R çakıl, G çatlak, B yama ve yağ. */
function asphaltTexture() {
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { img.data[i * 4] = 70 + rnd() * 110; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'lighter';
  const tile = (paint) => { for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) { g.save(); g.translate(ox, oy); paint(); g.restore(); } };
  for (let i = 0; i < 2600; i++) { const x = rnd() * S, y = rnd() * S, r = range(1, 3.2), k = Math.floor(range(20, 90)); g.fillStyle = `rgb(${k},0,0)`; g.beginPath(); g.ellipse(x, y, r, r * range(0.6, 1), rnd() * 3, 0, TAU); g.fill(); }
  const walk = (x, y, a, steps, width, branch) => {
    const pts = [[x, y]];
    for (let i = 0; i < steps; i++) { a += jit(0.75); x += Math.cos(a) * 9; y += Math.sin(a) * 9; pts.push([x, y]); if (branch && rnd() < 0.1) walk(x, y, a + (rnd() < 0.5 ? 1 : -1) * range(0.7, 1.4), Math.floor(steps * range(0.15, 0.4)), width * 0.6, false); }
    tile(() => { g.lineJoin = 'round'; for (const [w, k] of [[width * 3, 60], [width, 195]]) { g.strokeStyle = `rgb(0,${k},0)`; g.lineWidth = w; g.beginPath(); pts.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](px, py)); g.stroke(); } });
  };
  for (let i = 0; i < 13; i++) walk(rnd() * S, rnd() * S, rnd() * TAU, 70, range(1.4, 3.4), true);
  for (let k = 0; k < 5; k++) { // timsah sırtı çatlak
    const cx = rnd() * S, cy = rnd() * S;
    for (let i = 0; i < 34; i++) walk(cx + jit(95), cy + jit(95), rnd() * TAU, 5, 1.5, false);
  }
  for (let i = 0; i < 7; i++) { const x = rnd() * S, y = rnd() * S, w = range(90, 260), h = range(70, 330), k = Math.floor(range(40, 120)); tile(() => { g.fillStyle = `rgb(0,0,${k})`; g.fillRect(x, y, w, h); g.strokeStyle = 'rgb(0,90,0)'; g.lineWidth = 3; g.strokeRect(x, y, w, h); }); }
  for (let i = 0; i < 16; i++) { const x = rnd() * S, y = rnd() * S, r = range(12, 60); tile(() => { const grad = g.createRadialGradient(x, y, 0, x, y, r); grad.addColorStop(0, 'rgb(0,0,150)'); grad.addColorStop(1, 'rgb(0,0,0)'); g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2); }); }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// --- geometri çorbası: sabit parçalar dilim başına tek ağda birleşir. color.a: 0 beton/toz, 1 çelik, 1'den büyük kor ---
const SOOT = [0.020, 0.018, 0.017, 0.5], RUST = [0.105, 0.046, 0.022, 0.25], ASH = [0.15, 0.145, 0.135, 0.05], STEEL = [0.15, 0.155, 0.15, 0.75], BLACK = [0.016, 0.016, 0.017, 0.3], CONCRETE = [0.25, 0.243, 0.225, 0.02], TIMBER = [0.085, 0.066, 0.048, 0.1];
const mixed = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), p3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1);
const pose = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(p3.set(x, y, z), q4.setFromEuler(e3.set(rx, ry, rz)), one);

class Soup {
  position = []; normal = []; color = []; index = [];
  add(geo, matrix, color) {
    const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color, base = this.position.length / 3;
    n3.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      p3.fromBufferAttribute(p, i).applyMatrix4(matrix); this.position.push(p3.x, p3.y, p3.z);
      p3.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); this.normal.push(p3.x, p3.y, p3.z);
      if (color) this.color.push(...color); else this.color.push(c.getX(i), c.getY(i), c.getZ(i), c.getW(i));
    }
    if (geo.index) for (const i of geo.index.array) this.index.push(base + i); else for (let i = 0; i < p.count; i++) this.index.push(base + i);
    return this;
  }
  box(w, h, d, color, ...at) { return this.add(new THREE.BoxGeometry(w, h, d, cuts(w), cuts(h), cuts(d)), pose(...at), color); }
  rod(r, l, color, sides, ...at) { return this.add(new THREE.CylinderGeometry(r, r, l, sides, 1), pose(...at), color); }
  geometry() {
    const geo = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 4]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
    geo.setIndex(this.index);
    return geo;
  }
}
let coarse = false; // uzaktaki enkaz az üçgenli kurulur
const cuts = (l) => clamp(Math.round(l / (coarse ? 2 : 0.75)), 1, 8);

/** Yanık enkaz: sac bükülür, renk is, pas ve kül arasında gezer; glow > 0 ise dipte kor kalır. */
function burnt(soup, bend, glow = 0) {
  const geo = soup.geometry(), p = geo.attributes.position, c = geo.attributes.color, s = rnd() * 9;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = bend * Math.min(1, 0.2 + y * 0.7);
    const rust = clamp(0.5 + 0.9 * Math.sin(x * 1.9 + s) * Math.sin(y * 3.1 + z * 2.3 + s), 0, 1), ash = clamp(Math.sin(x * 1.1 - z * 1.7 + s * 2) * 1.4 - 0.7 + y * 0.12, 0, 0.7);
    const own = [c.getX(i), c.getY(i), c.getZ(i), c.getW(i)], tone = mixed(mixed(own, RUST, rust * 0.75), ASH, ash * 0.6);
    c.setXYZW(i, tone[0], tone[1], tone[2], glow && y < 0.75 && Math.sin(x * 2.3 + s) > 0.45 ? 1 + glow : tone[3]);
    p.setXYZ(i, x + k * Math.sin(y * 3.4 + z * 2 + s), Math.max(-0.02, y - k * (0.55 + 0.55 * Math.sin(x * 1.8 + z * 2.4 + s))), z + k * Math.sin(x * 2.3 + y * 1.9 + s + 4));
  }
  geo.computeVertexNormals();
  return geo;
}

const wheel = (s, x, y, z, r, bare) => { s.rod(r * 0.62, 0.2, RUST, 7, x, y, z, PI / 2); if (!bare && !coarse) s.add(new THREE.TorusGeometry(r * 0.8, r * 0.26, 5, 10), pose(x, y, z), BLACK); };

/** Sivil araba kabuğu; burnu +x'te. van: yüksek kabin. */
function carWreck(van, glow) {
  const s = new Soup(), y0 = 0.2, L = 2.1, W = 0.84, top = van ? 1.42 : 1.12, body = new THREE.Shape();
  body.moveTo(-L, y0 + 0.08); body.lineTo(-L, 0.62); body.lineTo(-L + 0.06, 0.72); body.lineTo(van ? -L + 0.1 : -1.35, 0.76); body.lineTo(0.95, 0.76); body.lineTo(1.95, 0.62); body.lineTo(L, 0.5); body.lineTo(L, y0 + 0.05);
  body.lineTo(1.72, y0); body.absarc(1.32, y0, 0.37, 0, PI, false); body.lineTo(-0.92, y0); body.absarc(-1.3, y0, 0.37, 0, PI, false); body.closePath();
  const shell = new THREE.ExtrudeGeometry(body, { depth: W * 2, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -W), paint = pick([[0.07, 0.075, 0.08, 0.5], [0.1, 0.09, 0.075, 0.5], [0.05, 0.06, 0.055, 0.5], SOOT, SOOT]);
  s.add(shell, pose(0, 0, 0), paint);
  s.box(1.5, 0.02, 1.4, BLACK, -0.3, 0.775, 0); // boş iç hacim
  const back = van ? -1.95 : -1.2, rear = van ? -1.98 : -1.62;
  for (const z of [-0.74, 0.74]) {
    const post = (x0, x1, y1, w = 0.07) => { const l = Math.hypot(x1 - x0, y1 - 0.74); s.box(w, l, 0.06, paint, (x0 + x1) / 2, (0.74 + y1) / 2, z * 0.97, 0, 0, -Math.atan2(x1 - x0, y1 - 0.74)); };
    post(1.0, 0.42, top); post(-0.32, -0.32, top); post(rear, back, top);
    if (van) post(-1.15, -1.15, top);
  }
  s.box(0.42 - back + 0.1, 0.04, 1.46, paint, (0.42 + back) / 2, top + 0.02, 0);
  s.box(0.09, 0.42, 1.2, SOOT, -0.35, 0.9, 0); s.box(0.09, 0.38, 0.44, SOOT, 0.25, 0.88, 0.36);
  s.box(1.0, 0.03, 1.5, paint, 1.5, 0.80 + (rnd() < 0.5 ? 0.18 : 0), 0, 0, 0, rnd() < 0.5 ? 0.32 : -0.16); // kaput
  for (const x of [1.32, -1.3]) for (const z of [-0.72, 0.72]) wheel(s, x, 0.26, z, 0.31, rnd() < 0.6);
  return burnt(s, 0.09, glow);
}

/** Askerî kamyon iskeleti ya da otobüs; burnu +x'te. */
export function truckWreck(glow) {
  const s = new Soup();
  for (const z of [-0.42, 0.42]) s.box(6, 0.18, 0.1, SOOT, 0, 0.72, z);
  for (const x of [2.1, -1.2, -2.3]) for (const z of [-0.9, 0.9]) if (rnd() < 0.85) wheel(s, x, 0.38, z, 0.44, rnd() < 0.7);
  s.box(1.15, 0.5, 1.15, SOOT, 2.35, 1.12, 0); s.box(0.08, 0.5, 1.9, SOOT, 1.65, 1.2, 0); s.box(0.08, 1.45, 1.9, SOOT, 0.45, 1.6, 0); s.box(1.25, 0.06, 1.95, SOOT, 1.05, 2.3, 0, 0, 0, 0.08);
  for (const z of [-0.93, 0.93]) { s.box(0.08, 0.95, 0.07, SOOT, 1.6, 1.85, z); s.box(1.15, 0.55, 0.05, SOOT, 1.05, 1.2, z); }
  s.box(3.2, 0.09, 2.1, SOOT, -1.45, 1.0, 0);
  for (const z of [-1.03, 1.03]) s.box(3.2, 0.32, 0.05, SOOT, -1.45, 1.22, z);
  for (let i = 0; i < 5; i++) if (rnd() < 0.85) s.add(new THREE.TorusGeometry(1.02, 0.03, 4, 9, PI), pose(-2.95 + i * 0.75, 1.35, 0, 0, PI / 2), SOOT);
  for (const z of [-0.35, 0.35]) s.rod(0.025, 3, SOOT, 4, -1.45, 2.28, z, 0, 0, PI / 2);
  return burnt(s, 0.16, glow);
}
function busWreck(glow) {
  const s = new Soup(), L = 4.7;
  for (const z of [-1.2, 1.2]) {
    s.box(L * 2, 0.75, 0.05, mixed(SOOT, ASH, 0.3), 0, 0.85, z); s.box(L * 2, 0.24, 0.05, SOOT, 0, 2.42, z);
    for (let i = 0; i <= 7; i++) s.box(0.09, 1.2, 0.07, SOOT, -L + 0.05 + i * (L * 2 - 0.1) / 7, 1.8, z);
    for (const x of [3.1, -2.8]) wheel(s, x, 0.4, z * 0.88, 0.45, rnd() < 0.5);
  }
  s.box(L * 2, 0.05, 2.35, SOOT, 0, 2.58, 0); s.box(L * 2, 0.06, 2.3, SOOT, 0, 0.55, 0); s.box(0.06, 0.8, 2.4, SOOT, L, 0.9, 0); s.box(0.06, 2, 2.4, SOOT, -L, 1.5, 0); s.box(0.07, 0.25, 2.4, SOOT, L, 2.42, 0);
  for (let i = 0; i < 6; i++) for (const z of [-0.65, 0.65]) s.box(0.08, 0.7, 0.8, SOOT, -3.6 + i * 1.15, 1.1, z, 0, 0, 0.15);
  return burnt(s, 0.17, glow);
}

/** New Jersey bariyeri, boyu x'te. */
const JERSEY = (() => {
  const s = new THREE.Shape([[-0.3, 0], [-0.3, 0.08], [-0.17, 0.3], [-0.085, 0.84], [0.085, 0.84], [0.17, 0.3], [0.3, 0.08], [0.3, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  return (length) => new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: !coarse, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }).translate(0, 0, -length / 2).rotateY(PI / 2);
})();

function rockGeometry(detail) {
  const geo = new THREE.IcosahedronGeometry(0.5, detail), p = geo.attributes.position, d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); d.multiplyScalar(1 + 0.32 * Math.sin(d.x * 9 + 1) * Math.sin(d.y * 11) + 0.2 * Math.sin(d.z * 13)); p.setXYZ(i, d.x, d.y, d.z); }
  geo.computeVertexNormals();
  return geo;
}
function tuftGeometry() {
  const position = [], index = [];
  for (let i = 0; i < 7; i++) {
    const a = rnd() * TAU, s = range(0.15, 0.6), h = range(0.45, 1), w = 0.02, ox = jit(0.12), oz = jit(0.12), c = Math.cos(a), d = Math.sin(a), b = position.length / 3;
    position.push(ox - d * w, 0, oz + c * w, ox + d * w, 0, oz - c * w, ox + c * s * 0.35 - d * w * 0.7, h * 0.7, oz + d * s * 0.35 + c * w * 0.7, ox + c * s * 0.35 + d * w * 0.7, h * 0.7, oz + d * s * 0.35 - c * w * 0.7, ox + c * s, h * range(0.6, 1), oz + d * s);
    index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}

// --- malzemeler ---
/** Malzemenin üstüne kod ekler; before: parçadan önce girecek kod. */
function extend(material, uniforms, pars, before) {
  const base = material.onBeforeCompile, key = material.customProgramCacheKey() + pars + Object.values(before).join('');
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${pars}`);
    for (const [chunk, code] of Object.entries(before)) shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, `${code}\n#include <${chunk}>`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

const FIRES = 7;
// Enkaz ateşinin çevreye vurduğu ışık; ışık sayısı değişmesin diye gerçek ışık değil.
const FIRELIGHT = /* glsl */`
  uniform vec4 uFires[${FIRES}]; // x, y, z, güç
  float firelight(vec3 p, vec3 n) {
    float sum = 0.0;
    for (int i = 0; i < ${FIRES}; i++) {
      vec3 d = uFires[i].xyz - p;
      float q = dot(d, d), beat = 0.8 + 0.2 * sin(uTime * (7.0 + float(i)) + float(i) * 2.0) * sin(uTime * 4.3 + float(i));
      sum += uFires[i].w * beat / (0.7 + q) * smoothstep(70.0, 6.0, q) * (0.3 + 0.7 * max(dot(n, d) / sqrt(q + 0.01), 0.0));
    }
    return sum;
  }`;
const WORLD_NORMAL = 'inverseTransformDirection(normal, viewMatrix)';

/** Kameraya dönük dikey şerit (alev ya da duman); örnek matrisi yalnızca yer ve boy taşır. */
function plume(material, uTime, lean, code) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime, uNoise: { value: noiseTexture } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlume;').replace('#include <project_vertex>', /* glsl */`
      vec3 foot = instanceMatrix[3].xyz;
      vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - foot));
      vec3 at = foot + side * position.x * length(instanceMatrix[0].xyz) + vec3(${lean} * uv.y * uv.y, position.y, 0.0) * length(instanceMatrix[1].xyz);
      vPlume = vec3(uv, fract(foot.x * 0.37 + foot.z * 0.21));
      vec4 mvPosition = viewMatrix * vec4(at, 1.0);
      gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise;\nuniform float uTime;\nvarying vec3 vPlume;').replace('#include <alphamap_fragment>', code);
  };
  material.customProgramCacheKey = () => code + lean;
  return material;
}

export function createConvoy(scene) {
  state = 11;
  const group = new THREE.Group();
  scene.add(group);

  const chains = buildChains(), props = chains.flat();
  // Zincir dışı tekler: yol kenarında, siperin çevresinde
  for (const [type, x, z] of [['barrel', 4.5, -6.4], ['crate', 27.8, -6.2], ['barrel', 37, -7.6], ['barrel', 38, -8.2], ['crate', 60.3, -7.4], ['barrel', 84.6, -7.8], ['crate', 100.4, -6.6], ['barrel', 108.6, -8], ['barrel', 132, -7], ['vehicle', 33, -24], ['barrel', 30.2, -23.4]])
    props.push({ type, x, z, rot: type === 'vehicle' ? 0.5 : rnd() * TAU });
  const cars = props.filter((p) => p.type === 'vehicle');
  const enemySpots = placeEnemies(props);

  const lines = enemySpots.flatMap((s) => sightLines(s)), obstacles = [], fires = [];
  const free = (o, margin = 0.12) => !lines.some((l) => blocks(l, o, margin));
  const taken = (x, z, gap) => obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < gap + o.r) || enemySpots.some((s) => Math.abs(s.x - x) < gap + s.w / 2 && Math.abs(s.z - 0.4 - z) < gap + 0.6)
    || props.some((p) => (p.type === 'vehicle' ? nearVehicle(x, z, p, gap) : Math.hypot(p.x - x, p.z - z) < gap + 0.4));
  /** Uzun parçayı çember dizisine çevirir; yer uygunsa kaydeder. */
  const claim = (x, z, rot, half, r, tall, { gap = 0.2, check = true } = {}) => {
    const n = Math.max(1, Math.ceil(half * 2 / (r * 1.6))), body = [];
    for (let i = 0; i <= n; i++) { const k = (i / n * 2 - 1) * Math.max(0, half - r * 0.6), px = x + Math.cos(rot) * k, pz = z - Math.sin(rot) * k; body.push({ x: px, z: pz, r, top: groundY(px, pz) + tall }); }
    if (body.some((o) => o.z > -3.3 || (check && taken(o.x, o.z, gap + r)) || !free(o))) return false;
    obstacles.push(...body);
    return true;
  };

  const NEAR = 23, FAR = 35, near = new Map(), far = new Map(), floor = new Map();
  const soupAt = (x, z, low) => { // low: gölgesiz yer ayrıntısı
    const [map, size] = low ? [floor, 28] : z > -27 ? [near, NEAR] : [far, FAR], key = Math.floor((x - X0) / size);
    if (!map.has(key)) map.set(key, new Soup());
    return map.get(key);
  };
  const scatter = (count, tries, make) => { for (let n = 0; n < count && tries > 0; tries--) if (make()) n++; };
  const sit = (x, z, lift = 0) => groundY(x, z) + lift;
  /** Zeminin eğimine yatırılmış duruş. */
  const rest = (x, z, rot, half, lift = 0, roll = 0) => { const c = Math.cos(rot) * half, s = -Math.sin(rot) * half; return pose(x, (groundY(x + c, z + s) + groundY(x - c, z - s)) / 2 + lift, z, roll, rot, Math.atan2(groundY(x + c, z + s) - groundY(x - c, z - s), half * 2)); };

  // Enkazlar: iri olanlar hiçbir hattı kesmeyen boşluklara, alçak arabalar sac siperlerin yanına
  const big = (geo, x, z, rot, half, tall, burning, roll = 0, lift = 0) => {
    if (!claim(x, z, rot, half, 1.25, tall)) return false;
    coarse = z < -27;
    soupAt(x, z).add(geo(burning ? 1.2 : 0), rest(x, z, rot, half * 0.6, lift, roll));
    if (burning && fires.length < FIRES) fires.push([x, sit(x, z, 0.6), z, burning]);
    return true;
  };
  const roadside = () => { const z = range(-46, -15), [c, half] = pick(ROADS); return [c + pick([-1, 1]) * (half + range(-1.5, 3)) + roadOff(z), z]; };
  scatter(2, 900, () => { const [x, z] = roadside(); return x > -10 && x < 145 && big(truckWreck, x, z, alongRoad(z) + jit(0.5), 3.1, 2.6, fires.length ? 0 : 1.3); });
  scatter(3, 900, () => { const [x, z] = roadside(); return x > -10 && x < 145 && big(truckWreck, x, z, rnd() * TAU, 3.1, 2.1, 0, PI / 2, 1.05); });
  for (const [x, z, r, geo, b] of [[34, -50, 0.4, busWreck, 0], [88, -49, 0.2, busWreck, 1.6], [61, -52, 1.3, truckWreck, 0], [124, -50, 0.9, truckWreck, 1.4], [8, -48, 1.1, truckWreck, 0], [152, -30, 1, busWreck, 0], [160, -16, 0.6, truckWreck, 1], [-22, -22, 1.2, busWreck, 0], [-17, -36, 0.8, truckWreck, 1]]) big(geo, x, z, r, geo === busWreck ? 4.7 : 3.1, 2.7, b);
  const plates = enemySpots.filter((s) => s.material === 'metal');
  for (const s of plates) scatter(1, 22, () => {
    const van = rnd() < 0.3, side = pick([-1, 1]), rot = rnd() * TAU, x = s.x + side * (s.w / 2 + range(1.2, 2.8)), z = s.z + range(-1.6, 0.8), burning = rnd() < 0.09 && fires.length < FIRES && z > -32 ? 0.8 : 0;
    if (!claim(x, z, rot, 2.1, 0.85, van ? 1.45 : 1.14, { gap: -0.25 })) return false;
    coarse = z < -27;
    soupAt(x, z).add(carWreck(van, burning), rest(x, z, rot, 1.4, -0.03));
    if (burning) fires.push([x, sit(x, z, 0.5), z, burning]);
    return true;
  });
  scatter(9, 600, () => {
    const z = range(-16, -4.6), x = range(-8, 140), rot = rnd() * TAU, flipped = rnd() < 0.3;
    if (!claim(x, z, rot, 2.1, 0.85, 1.14)) return false;
    coarse = false;
    soupAt(x, z).add(carWreck(false, 0), rest(x, z, rot, 1.4, flipped ? 1.12 : -0.03, flipped ? PI : 0));
    return true;
  });
  coarse = true;
  scatter(15, 400, () => { const z = range(-60, -46), x = range(-40, 180), rot = rnd() * TAU; if (roadEdge(x, z) > 1 || !claim(x, z, rot, 2.1, 0.85, 1.14)) return false; soupAt(x, z).add(carWreck(rnd() < 0.3, 0), rest(x, z, rot, 1.4)); return true; });

  // Orta refüj ve yan yol bariyerleri: yer yer kaymış, devrik, eksik
  const barriers = (u, z0, z1, missing) => {
    for (let z = z0; z > z1;) {
      const hit = rnd(), len = 2.7, rot = alongRoad(z) + (hit < 0.25 ? jit(0.5) : jit(0.03)), x = u + roadOff(z) + (hit < 0.25 ? jit(0.6) : jit(0.04)), down = hit > 0.9;
      coarse = z < -27;
      if (rnd() > missing && claim(x, z, rot, len / 2, 0.3, down ? 0.62 : 0.87, { gap: -0.1 }))
        soupAt(x, z).add(JERSEY(len), rest(x, z, rot, len / 2, down ? 0.28 : -0.02, down ? PI / 2 : 0), mixed(CONCRETE, ASH, rnd() * 0.5));
      z -= (len + 0.12) * Math.cos(roadTilt(z));
    }
  };
  barriers(MEDIAN, -4.6, -60, 0.1); barriers(96.6, -4.4, -52, 0.35); barriers(115, -6, -40, 0.5); barriers(16.8, -5, -44, 0.55);

  coarse = false;

  // Oluklu çelik korkuluk: dikmeler ve bükük kuşak
  const rail = (u, z0, z1) => {
    const soup = [], step = 2 * Math.cos(roadTilt(-20));
    for (let z = z0, i = 0; z > z1; z -= step, i++) soup.push({ x: u + roadOff(z), z, torn: Math.sin(i * 0.9 + u) * Math.sin(i * 0.37 + u * 2) });
    for (let i = 0; i < soup.length; i++) {
      const a = soup[i], b = soup[i + 1], y = sit(a.x, a.z), bent = Math.max(0, a.torn - 0.45);
      if (a.torn > 0.72 || !claim(a.x, a.z, 0, 0.1, 0.1, 0.75, { gap: -0.05 })) continue;
      soupAt(a.x, a.z).box(0.1, 0.8, 0.07, STEEL, a.x, y + 0.32, a.z, bent, alongRoad(a.z));
      if (!b || b.torn > 0.72 || taken(b.x, b.z, -0.02)) continue;
      const lift = [0.55 - bent * 0.7, 0.55 - Math.max(0, b.torn - 0.45) * 0.7], ya = y + lift[0], yb = sit(b.x, b.z) + lift[1];
      const len = Math.hypot(b.x - a.x, b.z - a.z), rot = Math.atan2(-(b.z - a.z), b.x - a.x), tilt = Math.atan2(yb - ya, len), tone = mixed(STEEL, RUST, clamp(0.25 + a.torn, 0, 0.8));
      for (const [dy, dz, lean] of [[0.11, 0.05, 0.5], [0.04, 0.05, -0.5], [-0.04, 0.05, 0.5], [-0.11, 0.05, -0.5]]) soupAt(a.x, a.z).add(new THREE.PlaneGeometry(len + 0.06, 0.09), pose((a.x + b.x) / 2 + Math.sin(rot) * dz, (ya + yb) / 2 + dy, (a.z + b.z) / 2 + Math.cos(rot) * dz, lean, rot, tilt), tone);
    }
  };
  for (const [c, half, , z0 = -3.8] of ROADS.slice(1, 6)) for (const s of [-1, 1]) if (Math.abs(c + s * half - MEDIAN) > 3) rail(c + s * (half + 0.55), z0 - rnd() * 3, -56);

  // Elektrik direkleri: ayakta, eğik, kırık ve devrik; teller yere sarkar
  const wire = [];
  const sag = (a, b, drop, n = 12) => { for (let i = 0; i < n; i++) for (const k of [i / n, (i + 1) / n]) { const x = lerp(a[0], b[0], k), z = lerp(a[2], b[2], k); wire.push(x, Math.max(groundY(x, z) + 0.02, lerp(a[1], b[1], k) - drop * 4 * k * (1 - k)), z); } };
  const pole = (x, z, h, tilt, dir) => { // tilt: dikeyden sapma; dir: devrildiği yön
    const y = sit(x, z), dx = Math.cos(dir) * Math.sin(tilt), dz = -Math.sin(dir) * Math.sin(tilt), up = Math.cos(tilt), soup = soupAt(x, z);
    const matrix = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, up, dz))).setPosition(x, y - 0.2, z);
    const part = (geo, color) => soup.add(geo, matrix, color);
    part(new THREE.CylinderGeometry(0.1, 0.17, h, 7, 3).translate(0, h / 2, 0), TIMBER);
    part(new THREE.BoxGeometry(2.1, 0.12, 0.1).translate(0, h - 0.5, 0.1), TIMBER); part(new THREE.BoxGeometry(1.4, 0.1, 0.1).translate(0, h - 1.2, 0.1), TIMBER);
    for (const k of [-0.95, -0.45, 0.45, 0.95]) part(new THREE.CylinderGeometry(0.035, 0.045, 0.14, 5).translate(k, h - 0.37, 0.1), ASH);
    return [-0.95, 0.45, 0.95].map((k) => { p3.set(k, h - 0.3, 0.1).applyMatrix4(matrix); return [p3.x, p3.y, p3.z]; });
  };
  for (const [u, z0, step, plan] of [[31, -7, 13, 'tfstt'], [80, -9, 14, 'ftstt'], [106.5, -6.5, 13, 'tsftt'], [-7, -8, 13, 'tftt'], [139, -8, 14, 'tsftt']]) {
    let last = null;
    [...plan].forEach((kind, i) => {
      let tips = null;
      scatter(1, 60, () => {
        const z = z0 - i * step + jit(1.6), x = u + roadOff(z) + jit(1.4), h = range(7.6, 8.8), dir = alongRoad(z) + (rnd() < 0.5 ? PI : 0) + jit(0.9);
        if (kind === 'f') { // devrik: gövde yerde
          const cx = x + Math.cos(dir) * h / 2, cz = z - Math.sin(dir) * h / 2;
          if (!claim(cx, cz, dir, h / 2, 0.22, 0.5, { gap: -0.1 })) return false;
          const fall = Math.atan2(groundY(x + Math.cos(dir) * h, z - Math.sin(dir) * h) + 0.45 - groundY(x, z), h);
          tips = pole(x, z, h, PI / 2 - fall, dir);
        } else {
          if (!claim(x, z, 0, 0.17, 0.17, 99, { gap: 0.2 })) return false;
          tips = pole(x, z, kind === 's' ? h * 0.9 : h, kind === 's' ? range(0.16, 0.3) : range(0.01, 0.07), rnd() * TAU);
        }
        return true;
      });
      if (tips && last) tips.forEach((t, k) => { if (rnd() < 0.8) sag(last[k], t, range(0.8, 2.2)); else { const a = pick([last[k], t]), ex = lerp(last[k][0], t[0], 0.45), ez = lerp(last[k][2], t[2], 0.45); sag(a, [ex, groundY(ex, ez) + 0.02, ez], 0.6); } });
      last = tips;
    });
  }

  // Yol levhaları: yazısız, delik deşik
  scatter(7, 300, () => {
    const [c, half] = pick(ROADS.slice(1, 6)), z = range(-34, -7), x = c + pick([-1, 1]) * (half + 1.1) + roadOff(z), tilt = jit(0.3);
    if (Math.abs(x - roadOff(z) - MEDIAN) < 3 || !claim(x, z, 0, 0.3, 0.32, 3, { gap: 0.1 })) return false;
    const y = sit(x, z), soup = soupAt(x, z), round = rnd() < 0.5;
    soup.rod(0.035, 2.7, STEEL, 6, x - Math.sin(tilt) * 1.3, y + 1.25, z, 0, 0, tilt);
    soup.add(round ? new THREE.CylinderGeometry(0.33, 0.33, 0.02, 16).rotateX(PI / 2) : new THREE.BoxGeometry(0.62, 0.62, 0.02).rotateZ(PI / 4), pose(x - Math.sin(tilt) * 2.4, y + 2.35, z + 0.05, 0, jit(0.4), tilt), mixed([0.30, 0.29, 0.26, 0.4], RUST, rnd() * 0.5));
    return true;
  });

  buildLitter(soupAt, taken);
  buildOverpass(soupAt, wire);
  buildTown(soupAt);

  while (fires.length < FIRES) fires.push([0, -99, 0, 0]);
  const uTime = { value: 0 }, uNoise = { value: noiseTexture }, uFires = { value: fires.map((f) => new THREE.Vector4(...f)) };

  const hard = extend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), { uTime, uNoise, uFires }, `uniform sampler2D uNoise;\nuniform float uTime;\n${FIRELIGHT}`, {
    roughnessmap_fragment: /* glsl */`
      vec3 gp = vFogWorld;
      vec4 dirtA = texture2D(uNoise, vec2(gp.x + gp.z * 0.8, gp.y + gp.z * 0.3) * 0.33), dirtB = texture2D(uNoise, vec2(gp.x - gp.z, gp.y * 0.8 - gp.x * 0.2) * 1.45);
      float gloss = min(vColor.a, 1.0);
      diffuseColor.rgb *= mix(0.5, 1.25, smoothstep(0.30, 0.68, dirtA.r * 0.55 + dirtB.a * 0.45));
      diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.52, 0.66, texture2D(uNoise, vec2(gp.x + gp.z, gp.y * 0.18) * 0.9).r); // akıntı izi`,
    metalnessmap_fragment: 'roughnessFactor = clamp(mix(0.95, 0.5, gloss) - 0.25 * smoothstep(0.42, 0.62, dirtB.r) * gloss, 0.34, 1.0);',
    clearcoat_normal_fragment_begin: 'normal = normalize(normal + (viewMatrix * vec4(dirtB.g - 0.5, dirtB.b - 0.5, dirtA.g - 0.5, 0.0)).xyz * mix(0.5, 0.28, gloss));',
    lights_fragment_begin: 'material.specularF90 = mix(0.15, 0.4, gloss);', // arkadan gelen ay isi griye boyamasın
    emissivemap_fragment: /* glsl */`
      float hot = max(vColor.a - 1.0, 0.0) * smoothstep(0.42, 0.60, dirtB.r + 0.06 * sin(uTime * 1.7 + gp.x * 3.0));
      totalEmissiveRadiance += hot * vec3(1.5, 0.26, 0.03) + firelight(vFogWorld, ${WORLD_NORMAL}) * (diffuseColor.rgb + 0.004) * vec3(5.0, 1.75, 0.42);`,
  });

  const ground = mudMaterial(uTime);
  ground.vertexColors = true; // r: asfaltın söküldüğü yer
  extend(ground, {
    uAsphalt: { value: asphaltTexture() }, uFires,
    uRoads: { value: ROADS.map((r) => new THREE.Vector3(...r)) },
    uTracks: { value: [[47.8, 0.7, 0.21, 0], [65.4, 0.9, 0.16, 2], [28, 7, 0.07, 1], [78, 9, 0.055, 0.4], [106, 8, 0.06, 2.2], [119.6, 0.8, 0.2, 1]].map((t) => new THREE.Vector4(...t)) },
  }, /* glsl */`
    uniform sampler2D uAsphalt;
    uniform vec3 uRoads[${ROADS.length}];
    uniform vec4 uTracks[6]; // u, savrulma, sıklık, evre
    ${FIRELIGHT}`, {
    roughnessmap_fragment: /* glsl */`
      vec2 rp = vec2(vFogWorld.x + 0.45 * vFogWorld.z - 4.0 * sin(-vFogWorld.z * 0.045), vFogWorld.z * 1.12);
      vec4 nA = texture2D(uNoise, vFogWorld.xz * 0.071 + 0.2), nB = texture2D(uNoise, vFogWorld.zx * 0.43);
      float edge = 99.0, off = 0.0, wide = 1.0, dashed = 0.0;
      for (int i = 0; i < ${ROADS.length}; i++) {
        float d = rp.x - uRoads[i].x;
        if (abs(d) - uRoads[i].y < edge) { edge = abs(d) - uRoads[i].y; off = d; wide = uRoads[i].y; dashed = uRoads[i].z; }
      }
      vec3 fine = texture2D(uAsphalt, rp * 0.37).rgb, wideTex = texture2D(uAsphalt, rp.yx * 0.105 + 0.31).rgb;
      float road = smoothstep(0.10, -0.10, edge + 0.22 + (nB.r - 0.5) * 1.3 + (nA.a - 0.5) * 1.3 + (fine.r - 0.5) * 0.25);
      road *= 1.0 - smoothstep(0.42, 0.52, vColor.r + (nB.a - 0.5) * 0.7);

      // Tekerlek izi: asfalta çamur taşır, çamurda oluk açar
      float tyre = 0.0, tread = 0.0;
      for (int i = 0; i < 6; i++) {
        vec4 t = uTracks[i];
        float c = rp.x - t.x - t.y * sin(vFogWorld.z * t.z + t.w), w = abs(abs(c) - 0.92);
        float m = smoothstep(0.21, 0.14, w);
        tyre = max(tyre, m); tread = max(tread, m * smoothstep(-0.25, 0.25, sin(rp.y * 34.0 + w * 26.0 * sign(c))));
      }
      tyre *= smoothstep(0.30, 0.48, nA.a + 0.12); tread *= tyre;

      float crack = max(fine.g * 0.75, wideTex.g);
      vec3 tar = vec3(0.064, 0.063, 0.060) * (0.35 + 1.35 * fine.r) * mix(0.62, 1.25, nA.r) * (1.0 - 0.5 * wideTex.b - 0.35 * fine.b);
      float aa = fwidth(rp.x) + 0.012;
      float paint = 1.0 - smoothstep(0.065, 0.065 + aa, abs(abs(off) - wide + 0.55));
      paint = max(paint, dashed * (1.0 - smoothstep(0.06, 0.06 + aa, abs(off))) * smoothstep(0.02, 0.0, abs(fract(rp.y / 7.0) - 0.25) - 0.22));
      paint *= smoothstep(0.30, 0.52, nB.r * 0.7 + fine.r * 0.35) * (1.0 - crack) * min(1.0, 0.14 / aa + 0.2);
      tar = mix(tar, vec3(0.30, 0.29, 0.26) * (0.5 + 0.8 * fine.r), paint * 0.75);
      tar *= 1.0 - 0.85 * crack;
      tar = mix(tar, vec3(0.010, 0.011, 0.011), puddle * 0.85);

      float silt = smoothstep(0.50, 0.63, nA.r * 0.45 + nB.a * 0.55 + 0.16 * smoothstep(-1.6, 0.0, edge));
      silt = max(silt * 0.85, tread * 0.8);
      float paved = road * (1.0 - silt);
      float gravel = smoothstep(1.7, 0.2, edge + (nB.a - 0.5) * 2.0) * (1.0 - puddle);
      vec3 soil = diffuseColor.rgb;
      soil = mix(soil, vec3(0.085, 0.078, 0.066) * (0.15 + 1.5 * fine.r * fine.r), gravel * 0.65);
      soil = mix(soil, vec3(0.060, 0.050, 0.028) * (0.4 + 1.1 * nB.r), smoothstep(0.50, 0.62, nA.a) * (1.0 - gravel) * (1.0 - road) * (1.0 - puddle) * 0.6); // ölü ot
      soil *= 1.0 - 0.5 * tyre * (0.55 + 0.45 * tread) * (1.0 - road);
      diffuseColor.rgb = mix(soil, tar, paved);
      wetness = mix(max(wetness, tyre * uWet.x), uWet.x * (0.45 + 0.55 * nB.r), paved);`,
    clearcoat_normal_fragment_begin: /* glsl */`
      vec2 grit = (texture2D(uNoise, rp * 1.9).gb - 0.5) * 0.5 + (texture2D(uNoise, rp * 0.31).gb - 0.5) * 0.25;
      normal = normalize(mix(normal, normalize(nonPerturbedNormal - (viewMatrix * vec4(grit.x, 0.0, grit.y, 0.0)).xyz), paved * (1.0 - puddle)));`,
    emissivemap_fragment: `totalEmissiveRadiance += firelight(vFogWorld, ${WORLD_NORMAL}) * (diffuseColor.rgb + 0.003) * vec3(5.0, 1.75, 0.42);`,
  });

  const small = []; // uzaktan seçilmeyen ayrıntı; update yalnızca oyuncunun çevresindekini çizdirir
  for (const [soups, cast] of [[near, true], [far, false], [floor, false]]) for (const soup of soups.values()) {
    const mesh = new THREE.Mesh(soup.geometry(), hard);
    mesh.castShadow = cast;
    mesh.receiveShadow = soups !== far;
    group.add(mesh);
    if (soups === floor) small.push(mesh);
  }
  const terrain = buildGround(group, ground);

  const stoneMat = extend(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), { uTime, uNoise, uFires }, `uniform sampler2D uNoise;\nuniform float uTime;\n${FIRELIGHT}`, { emissivemap_fragment: `totalEmissiveRadiance += firelight(vFogWorld, ${WORLD_NORMAL}) * diffuseColor.rgb * vec3(5.0, 1.75, 0.42);` });
  const KINDS = {
    rock: { size: 40, geo: rockGeometry(1), mat: stoneMat },
    pebble: { size: 56, geo: rockGeometry(0), mat: stoneMat },
    tuft: { size: 40, geo: tuftGeometry(), mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide }) },
  };
  const chunks = new Map(), size = new THREE.Vector3(), tint = new THREE.Color();
  const put = (kind, x, y, z, sx, sy, sz, rx, ry, rz, rgb) => {
    const key = `${kind}:${Math.floor((x - X0) / KINDS[kind].size)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push([pose(x, y, z, rx, ry, rz).scale(size.set(sx, sy, sz)), rgb]);
  };
  const stone = (x, z, s, k) => put(s > 0.22 ? 'rock' : 'pebble', x, groundY(x, z) + s * 0.1, z, s * range(0.9, 1.6), s * range(0.45, 0.8), s, jit(0.4), rnd() * TAU, jit(0.4), [0.085 * k, 0.082 * k, 0.076 * k]);
  for (const [cx, cz, r] of CRATERS) for (let i = 0; i < 17; i++) { const a = rnd() * TAU, d = r * (0.75 + 1.3 * rnd() ** 1.6); stone(cx + Math.cos(a) * d, Math.min(-3.3, cz + Math.sin(a) * d), range(0.1, 0.55), range(0.5, 1)); }
  for (let i = 0; i < 230; i++) { const x = range(-24, 154), z = lerp(2.8, -20, rnd() ** 1.4); stone(x, z, z > -3 ? range(0.03, 0.12) : range(0.05, 0.26), range(0.6, 1.4)); }
  for (let i = 0; i < 1500; i++) {
    const x = range(-24, 154), z = -1.9 - 24 * rnd() ** 1.4, s = range(0.16, 0.5), k = range(0.55, 1.15);
    if (roadEdge(x, z) < 0.5 || Math.sin(x * 0.7 + z * 0.5) + Math.sin(z * 0.8 - x * 0.3) < -0.5) continue;
    put('tuft', x, groundY(x, z) - 0.02, z, s, s, s, jit(0.15), rnd() * TAU, jit(0.15), [0.10 * k, 0.083 * k, 0.047 * k]);
  }
  for (const [key, own] of chunks) {
    const { geo, mat } = KINDS[key.split(':')[0]], mesh = new THREE.InstancedMesh(geo, mat, own.length);
    own.forEach(([matrix, rgb], i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, tint.setRGB(...rgb)); });
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    group.add(mesh); small.push(mesh);
  }
  for (const mesh of small) if (!mesh.boundingSphere) { mesh.geometry.computeBoundingSphere(); mesh.boundingSphere = mesh.geometry.boundingSphere; }

  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  group.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x0a0b0b })));

  // Alev ve duman: birer draw call
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), flameAt = [], smokeAt = [];
  for (const [x, y, z, power] of fires) if (power) {
    for (let i = 0; i < 3; i++) flameAt.push([x + jit(0.8), y - 0.35, z + jit(0.5), 0.9 * power, range(1, 1.7) * power, 0.9]);
    smokeAt.push([x, y + 0.5, z, 3.2, 13, 0.55]);
  }
  // Kasaba: yangınlar shader'daki ufuk parıltısının önüne düşer (x 40-47, 112, 160)
  for (const [x, z, w, h] of [[34, -86, 4, 5], [43, -95, 6, 8], [48, -86, 4, 6], [55, -95, 4, 5], [-34, -86, 4, 5], [106, -86, 4, 5], [113, -95, 6, 7], [152, -86, 4, 5], [161, -95, 7, 9], [170, -86, 4, 5]]) flameAt.push([x, sit(x, z, z < -90 ? 5 : 2.5), z, w, h, 0.38]);
  for (const [x, z, h] of [[44, -98, 34], [113, -99, 26], [161, -99, 34], [-33, -99, 24]]) smokeAt.push([x, sit(x, z, 5), z, h * 0.4, h, 0.75]);
  const instanced = (list, material, order) => {
    const mesh = new THREE.InstancedMesh(quad, material, list.length);
    list.forEach(([x, y, z, w, h, k], i) => { mesh.setMatrixAt(i, m4.makeScale(w, h, 1).setPosition(x, y, z)); mesh.setColorAt(i, tint.setScalar(k)); });
    mesh.frustumCulled = false; // boyu shader verir
    mesh.renderOrder = order;
    group.add(mesh);
  };
  instanced(smokeAt.sort((a, b) => a[2] - b[2]), plume(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), uTime, '0.28', /* glsl */`
    vec2 sp = vPlume.xy;
    float puff = texture2D(uNoise, vec2(sp.x * 0.35 + vPlume.z, sp.y * 0.8 - uTime * 0.035)).r * 0.6 + texture2D(uNoise, vec2(sp.x * 0.9 - vPlume.z, sp.y * 2.1 - uTime * 0.09)).a * 0.4;
    float body = 1.0 - abs(sp.x * 2.0 - 1.0) / (0.28 + 0.72 * sp.y);
    diffuseColor.a = vColor.x * smoothstep(0.0, 0.75, body + (puff - 0.5) * 1.7) * smoothstep(0.0, 0.05, sp.y) * pow(max(1.0 - sp.y, 0.0), 0.8);
    diffuseColor.rgb = vec3(0.020, 0.019, 0.018) * (0.6 + 1.4 * puff);`), 2);
  instanced(flameAt, plume(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), uTime, '0.05', /* glsl */`
    vec2 fp = vPlume.xy;
    float lick = texture2D(uNoise, vec2(fp.x * 0.30 + vPlume.z, fp.y * 0.34 - uTime * 0.42)).r * 0.6 + texture2D(uNoise, vec2(fp.x * 0.8 - vPlume.z, fp.y * 0.8 - uTime * 0.95)).a * 0.4;
    float body = 1.0 - abs(fp.x * 2.0 - 1.0) * (0.9 + 1.5 * fp.y) - 0.75 * fp.y + (lick - 0.5) * 3.2;
    diffuseColor.rgb = vColor.xxx * mix(vec3(0.75, 0.11, 0.012), vec3(2.3, 0.95, 0.24), smoothstep(0.45, 1.25, body)) * smoothstep(0.12, 0.6, body) * smoothstep(0.0, 0.1, fp.y) * smoothstep(1.0, 0.7, fp.y);
    diffuseColor.a = 1.0;`), 3);

  const corpseSpots = [[4, -2.7, 0.5], [12.2, 1.2, 2.6], [20.4, -3.2, 4.1], [28.2, -2.4, 1.2], [44.4, -2.8, 5.4], [52.2, 1.3, 0.3], [60.2, -2.9, 3.3],
    [68.4, -4.6, 1.7], [76.4, -2.4, 4.8], [84.3, 1.2, 2.1], [92.3, -3.6, 0.8], [108.4, -2.8, 3.8], [116.4, -3.4, 5.7]].map(([x, z, rot]) => ({ x, z, rot }));

  return {
    id: 'convoy', name: 'Vurulmuş konvoy', length: COVERS.at(-1)[0], start: START, ...terrain,
    coverSpots: COVERS.map(([x, w, h, material]) => ({ x, w, h, material })),
    enemySpots, props, corpseSpots,
    obstacles, chains, // yalnızca denetim için (dev/convoy.html)
    update(dt, t, focusX) {
      uTime.value = t % 3600;
      for (const mesh of small) mesh.visible = Math.abs(mesh.boundingSphere.center.x - focusX) < mesh.boundingSphere.radius + 20;
    },
    setVisible(on) { group.visible = on; },
  };
}

/** Saçılmış bavul, sandık, lastik, giysi, kâğıt: kaçanların bıraktıkları. Hepsi alçak, şeridin dışında. */
function buildLitter(soupAt, taken) {
  const LEATHER = [[0.085, 0.045, 0.025, 0.35], [0.035, 0.042, 0.055, 0.3], [0.075, 0.022, 0.02, 0.35], [0.06, 0.055, 0.045, 0.3], [0.03, 0.032, 0.03, 0.3]], CLOTH = [[0.13, 0.12, 0.10, 0], [0.05, 0.06, 0.08, 0], [0.12, 0.035, 0.03, 0], [0.09, 0.085, 0.06, 0], [0.16, 0.155, 0.14, 0]];
  const local = (soup, x, z, rot, lift, roll = 0) => { const base = pose(x, groundY(x, z) + lift, z, roll, rot); return (geo, color, ...at) => soup.add(geo, base.clone().multiply(pose(...at)), color); };
  const half = (part, w, h, d, tone, y, tip) => { // bavul kabuğu: gövde, kuşak, köşe demirleri
    part(new THREE.BoxGeometry(w, h, d), tone, 0, y, 0, tip);
    for (const k of [-0.3, 0.3]) part(new THREE.BoxGeometry(0.035, h + 0.012, d + 0.012), mixed(tone, [0.2, 0.15, 0.09, 0.3], 0.45), k * w, y, 0, tip);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(new THREE.BoxGeometry(0.05, h + 0.016, 0.05), mixed(STEEL, BLACK, 0.5), sx * (w / 2 - 0.02), y, sz * (d / 2 - 0.02));
  };
  const lump = new THREE.SphereGeometry(0.5, 7, 4, 0, TAU, 0, PI / 2);
  const cloth = (soup, x, z, s) => soup.add(lump, pose(x, groundY(x, z) + 0.02, z, jit(0.3), rnd() * TAU, jit(0.3)).scale(p3.set(s * range(0.8, 1.7), s * 0.22, s)), pick(CLOTH));
  const spot = (z0, z1, gap) => { for (let i = 0; i < 40; i++) { const z = lerp(z0, z1, rnd() ** 1.3), x = range(-20, 150); if (z < 1.25 && z > -1.7) continue; if (!taken(x, z, gap) && !COVERS.some(([c]) => Math.abs(c - x) < 1.6 && z > -2)) return [x, z]; } return null; };
  for (let i = 0; i < 74; i++) {
    const at = spot(-1.9, -14, 0.5); if (!at) continue;
    const [x, z] = at, soup = soupAt(x, z, true), w = range(0.5, 0.78), d = range(0.34, 0.48), h = range(0.15, 0.22), tone = pick(LEATHER), open = rnd() < 0.42;
    if (open) {
      const part = local(soup, x, z, rnd() * TAU, 0.01);
      half(part, w, h * 0.6, d, tone, h * 0.3); part(new THREE.BoxGeometry(w * 0.92, 0.012, d * 0.9), CLOTH[4], 0, h * 0.6 + 0.004);
      part(new THREE.BoxGeometry(w, d, h * 0.5), tone, 0, d * 0.42, -d * 0.62, -0.42); // açık kapak
      for (let k = 0; k < 3; k++) part(lump.clone().scale(0.26, 0.11, 0.2), pick(CLOTH), jit(w * 0.3), h * 0.62, jit(d * 0.25), 0, rnd() * 3);
      for (let k = 0; k < 4; k++) cloth(soup, x + jit(0.9), z + jit(0.5), range(0.18, 0.36));
    } else {
      const flat = rnd() < 0.8, part = local(soup, x, z, rnd() * TAU, flat ? 0 : d / 2 - h / 2, flat ? 0 : PI / 2);
      half(part, w, h, d, tone, h / 2); part(new THREE.TorusGeometry(0.07, 0.013, 4, 7, PI), BLACK, 0, h / 2, d / 2, PI / 2);
    }
  }
  for (let i = 0; i < 30; i++) { // kırık tahta sandık
    const at = spot(-1.9, -15, 0.6); if (!at) continue;
    const [x, z] = at, part = local(soupAt(x, z, true), x, z, rnd() * TAU, 0), broken = rnd() < 0.5;
    if (!broken) { part(new THREE.BoxGeometry(0.74, 0.34, 0.44), mixed(TIMBER, BLACK, 0.6), 0, 0.18); for (const s of [-1, 1]) for (let r = 0; r < 3; r++) part(new THREE.BoxGeometry(0.78, 0.1, 0.022), mixed(TIMBER, ASH, range(0.1, 0.5)), 0, 0.065 + r * 0.115, s * 0.23); }
    for (let k = 0; k < (broken ? 8 : 3); k++) part(new THREE.BoxGeometry(range(0.35, 0.85), 0.022, 0.1), mixed(TIMBER, ASH, rnd() * 0.6), jit(0.55), range(0.02, broken ? 0.16 : 0.42), jit(0.45), jit(0.35), rnd() * 3, jit(0.3));
  }
  for (let i = 0; i < 26; i++) { const at = spot(-1.9, -20, 0.6); if (!at) continue; const [x, z] = at, r = range(0.32, 0.46); soupAt(x, z, true).add(new THREE.TorusGeometry(r * 0.74, r * 0.27, 5, 12), pose(x, groundY(x, z) + r * 0.22, z, PI / 2 + jit(0.22), rnd() * TAU, 0), BLACK); }
  for (let i = 0; i < 330; i++) { // kâğıt ve sac kırığı
    const x = range(-20, 150), z = lerp(2.7, -11, rnd() ** 1.2), sheet = rnd() < 0.62;
    soupAt(x, z, true).add(new THREE.PlaneGeometry(sheet ? 0.21 : range(0.1, 0.4), sheet ? 0.15 : range(0.06, 0.22)).rotateX(-PI / 2), pose(x, groundY(x, z) + 0.014, z, jit(0.1), rnd() * TAU, jit(0.12)), sheet ? [0.26, 0.25, 0.22, 0] : mixed(SOOT, RUST, rnd()));
  }
}

/** Üst geçit: iki rampa arasında ayaklı tabliye, bir açıklığı çökmüş. */
function buildOverpass(soupAt, wire) {
  const A = 66, B = 164, line = (x) => -64 - (x - 90) * 0.07, ry = Math.atan2(0.07, 1), deckY = 8.6, tone = mixed(CONCRETE, BLACK, 0.35), dark = mixed(CONCRETE, BLACK, 0.45);
  const N = 6, W = (B - A) / N;
  for (let i = 0; i < N; i++) {
    const x = A + (i + 0.5) * W, z = line(x), gone = i === 1 || i === 4;
    if (!gone) {
      soupAt(x, z).box(W + 0.02, 0.35, 8.4, tone, x, deckY, z, 0, ry); soupAt(x, z).box(W - 0.3, 0.95, 0.5, dark, x, deckY - 0.6, z + 3.2, 0, ry); soupAt(x, z).box(W - 0.3, 0.95, 0.5, dark, x, deckY - 0.6, z - 2, 0, ry);
      for (let k = 0; k < 6; k++) if (rnd() < 0.85) soupAt(x, z).box(W / 6 - 0.12, 0.85, 0.2, tone, x - W / 2 + (k + 0.5) * W / 6, deckY + 0.6, line(x - W / 2 + (k + 0.5) * W / 6) + 4.05, 0, ry, jit(0.015));
    } else { // yarısı yere inmiş tabliye ve sarkan demirler
      const g = groundY(x, z), s = i === 1 ? 1 : -1;
      soupAt(x, z).box(W * 0.98, 0.9, 7.8, tone, x + s * 1.2, (deckY + g) / 2 - 0.3, z, jit(0.04), ry, s * Math.asin((deckY - g - 0.6) / (W * 1.02)));
      for (let k = 0; k < 9; k++) { const sx = x + (s > 0 ? -1 : 1) * W / 2, rz = z + 4 - k * 0.9; wire.push(sx, deckY + jit(0.3), rz, sx + s * range(0.3, 1.5), deckY - range(0.2, 1.6), rz + jit(0.3)); }
      for (let k = 0; k < 10; k++) { const bx = x + jit(W * 0.5), bz = z + jit(5), r = range(0.4, 1.6); soupAt(bx, bz).box(r * 1.5, r * 0.6, r, tone, bx, groundY(bx, bz) + r * 0.2, bz, jit(0.6), rnd() * 3, jit(0.6)); }
    }
    for (const dz of [2.6, -2.6]) { const px = A + i * W, pz = line(px) + dz, g = groundY(px, pz); soupAt(px, pz).rod(0.55, deckY - g, tone, 10, px, (deckY + g) / 2 - 0.5, pz); }
    { const px = A + i * W, pz = line(px); soupAt(px, pz).box(1.3, 0.8, 7.6, dark, px, deckY - 1.35, pz, 0, ry); }
  }
  for (const [x0, s] of [[A, -1], [B, 1]]) { // toprak rampalar
    const ramp = new THREE.Shape([new THREE.Vector2(0, deckY + 0.2), new THREE.Vector2(s * 46, 1.6), new THREE.Vector2(s * 46, -2), new THREE.Vector2(0, -2)]);
    const mid = x0 + s * 20;
    soupAt(mid, line(mid)).add(new THREE.ExtrudeGeometry(ramp, { depth: 9, bevelEnabled: false }).translate(0, 0, -4.5), pose(x0, 0, line(x0), 0, ry), [0.05, 0.042, 0.03, 0]);
    for (let k = 0; k < 12; k++) if (rnd() < 0.8) { const x = x0 + s * (k + 0.5) * 3.4; soupAt(x, line(x)).box(3.1, 0.8, 0.2, tone, x, deckY + 0.6 - (k + 0.5) * 3.4 * (deckY - 1.4) / 46, line(x) + 4.2, 0, ry, -s * Math.atan((deckY - 1.4) / 46)); }
  }
}

/** Ufuktaki yanan kasaba: katman katman yıkık bloklar, çatılar, su kulesi, baca; bazı pencereler kor. */
function buildTown(soupAt) {
  const WALL = [0.05, 0.047, 0.043, 0];
  for (let i = 0; i < 74; i++) {
    const layer = i % 3, z = [-88, -98, -108][layer] + jit(3), x = X0 + 6 + (i + rnd() * 0.8) * (X1 - X0 - 12) / 74, core = Math.max(Math.exp(-(((x - 44) / 34) ** 2)), Math.exp(-(((x - 160) / 30) ** 2)), 0.6 * Math.exp(-(((x - 112) / 22) ** 2)));
    const block = layer > 0 && rnd() < 0.3 + 0.5 * core, w = block ? range(8, 14) : range(5.5, 9), h = block ? range(8, 12 + 9 * core) : range(3.4, 5.5), d = range(6, 9), y = groundY(x, z), soup = soupAt(x, z), ry = jit(0.35);
    const face = pose(x, y, z, 0, ry), on = (geo, color, ...at) => soup.add(geo, face.clone().multiply(pose(...at)), color);
    if (block) { // üst kenarı dişli: her sütun ayrı boyda
      const n = 4, hit = rnd() < 0.6;
      for (let k = 0; k < n; k++) on(new THREE.BoxGeometry(w / n, h * (hit ? range(0.55, 1) : 1) + 2, d), WALL, (k + 0.5) * w / n - w / 2, h / 2 - 1.5 * (hit ? rnd() : 0) - 1, 0);
    } else {
      on(new THREE.BoxGeometry(w, h + 2, d), WALL, 0, h / 2 - 1);
      const roof = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.4, 0), new THREE.Vector2(0, w * 0.33), new THREE.Vector2(w / 2 + 0.4, 0)]);
      if (rnd() < 0.7) on(new THREE.ExtrudeGeometry(roof, { depth: d, bevelEnabled: false }), mixed(WALL, BLACK, 0.5), 0, h, -d / 2);
      else for (let k = 0; k < 4; k++) on(new THREE.BoxGeometry(0.2, w * 0.4, 0.2), BLACK, (k - 1.5) * w / 4, h + w * 0.12, 0, 0, 0, k < 2 ? -0.9 : 0.9); // yanmış çatı mertekleri
    }
    const lit = (core * 0.42 + 0.02) * range(0, 1.7);
    for (let fy = 1.6; fy < h * 0.75; fy += 2.8) for (let fx = -w / 2 + 1.2; fx < w / 2 - 0.6; fx += 1.9) { const burning = rnd() < lit; if (burning || rnd() < 0.5) on(new THREE.PlaneGeometry(0.9, 1.3), burning ? [0.02, 0.012, 0.01, 1 + range(0.6, 2.2)] : BLACK, fx, fy, d / 2 + 0.04); }
  }
  const tower = (x, z) => { const y = groundY(x, z), s = soupAt(x, z); for (const a of [0, 1, 2, 3]) s.box(0.35, 15, 0.35, WALL, x + Math.cos(a * PI / 2 + 0.7) * 2.2, y + 7.5, z + Math.sin(a * PI / 2 + 0.7) * 2.2); s.rod(3.2, 4, WALL, 12, x, y + 16.5, z); s.add(new THREE.ConeGeometry(3.4, 1.6, 12), pose(x, y + 19.3, z), WALL); };
  tower(83, -94); tower(-14, -96);
  for (const [x, h] of [[26, 25], [138, 22], [186, 27]]) { const z = -104, y = groundY(x, z); soupAt(x, z).add(new THREE.CylinderGeometry(1, 1.6, h, 10), pose(x, y + h / 2, z), WALL); }
}

function buildGround(group, material) {
  const tiles = [];
  const zs = [12, 8, 6, 5, 4.2, 3.6, 3.1, 2.6, 2.1, 1.6, 1.1, 0.6, 0, -0.6, -1.2, -1.8, -2.4, -3, -3.6, -4.3, -5, -5.8, -6.6, -7.4, -8.2, -9, -9.8, -10.6, -11.4, -12.2, -13.1, -14, -15, -16, -17, -18.1, -19.2, -20.3, -21.5, -22.7, -24, -25.4, -26.8, -28.3, -30, -32, -34, -36, -38, -40.5, -43, -46, -52, -62, -75, -92, -114];
  const SIZE = 28, SEG = 24, e = 0.08, n = new THREE.Vector3();
  for (let x0 = X0; x0 < X1; x0 += SIZE) {
    const soup = new Soup();
    zs.forEach((z, j) => {
      for (let i = 0; i <= SEG; i++) {
        const x = x0 + i * SIZE / SEG;
        n.set(groundY(x - e, z) - groundY(x + e, z), 2 * e, groundY(x, z - e) - groundY(x, z + e)).normalize();
        let torn = 0;
        for (const [cx, cz, r] of CRATERS) torn = Math.max(torn, 1 - smoothstep(Math.hypot(x - cx, z - cz) / r, 0.75, 1.5));
        soup.position.push(x, groundY(x, z), z); soup.normal.push(n.x, n.y, n.z); soup.color.push(torn, 0, 0, 1);
        if (j && i) { const b = j * (SEG + 1) + i, a = b - SEG - 1; soup.index.push(a - 1, a, b, a - 1, b, b - 1); }
      }
    });
    const mesh = new THREE.Mesh(soup.geometry(), material);
    mesh.receiveShadow = true;
    group.add(mesh);
    tiles.push(mesh.geometry);
  }
  return deformGround(groundY,tiles,X0,SIZE);
}
