// Yanmış, sisli çam ormanı. Sözleşme: docs/MIMARI.md "Haritalar".
import { deformGround } from './craters.js';
import * as THREE from 'three';
import { grimy, mudMaterial, noiseTexture } from './shaders.js';

const X0 = -72, X1 = 208, TAU = Math.PI * 2;
const { lerp, smoothstep, clamp } = THREE.MathUtils;

const COVERS = [
  [0, 2.0, 1.2, 'log'], [8.2, 1.8, 1.2, 'sandbag'], [15.9, 2.2, 1.25, 'log'], [24.3, 1.7, 1.2, 'wood'], [32.1, 2.4, 1.2, 'log'],
  [40.6, 1.9, 1.15, 'log'], [48.2, 2.0, 1.2, 'sandbag'], [56.4, 2.2, 1.25, 'log'], [64, 2.3, 1.2, 'log'], [72.3, 1.8, 1.2, 'wood'],
  [80.1, 2.1, 1.25, 'log'], [88.7, 2.0, 1.15, 'sandbag'], [96.3, 2.4, 1.2, 'log'], [104.4, 1.7, 1.25, 'log'], [112.2, 1.9, 1.2, 'wood'],
  [120.7, 2.2, 1.2, 'log'], [128.6, 2.0, 1.2, 'sandbag'],
];
const START = 64;
// Patikalar şeritten derine kıvrılır; ağaçlar bunlardan ve açıklıklardan uzak durur.
const PATHS = [{ x: 11, a: 4, p: 0.4 }, { x: 37, a: -5, p: 1.1 }, { x: 68, a: 5, p: 0.2 }, { x: 100, a: -4, p: 0.8 }, { x: 125, a: 5, p: 2 }];
const CLEARINGS = [[22, -27, 8], [54, -36, 9], [84, -24, 7], [113, -33, 9]];
// Araçlar patikada, burnu bize dönük: siperlerden dar görünür.
const VEHICLES = [[1, -27, -1.35], [3, -33, -1.75]].map(([i, z, rot]) => ({ type: 'vehicle', x: pathX(PATHS[i], z), z, rot }));
const EMBERS = 6;

function pathX(p, z) { return p.x + p.a * (Math.sin(-z * 0.075 + p.p) - Math.sin(p.p)); }
function pathDistance(x, z) {
  let best = Infinity;
  for (const p of PATHS) best = Math.min(best, Math.abs(x - pathX(p, z)));
  return best;
}

// Orman her açılışta aynı: oyuncu yeri tanır.
let state = 7;
const rnd = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const range = (a, b) => a + (b - a) * rnd();
const jit = (a) => (rnd() - 0.5) * 2 * a;

const lumps = (x, z) => Math.sin(x * 0.61 + z * 0.37) * Math.sin(z * 0.71 - x * 0.23) * 0.5 + Math.sin(x * 1.5 - z * 1.1 + 2) * 0.2 + Math.sin(x * 0.27 + 4) * Math.sin(z * 0.21 + 1) * 0.6;

let craters = []; // x, z, yarıçap; düşman yerlerinden gelir

function groundY(x, z = 0) {
  const depth = smoothstep(-z, 2, 9);
  let h = 0.12 * Math.sin(x * 0.19) + 0.05 * Math.sin(x * 0.47 + 1) + 0.02 * Math.sin(x * 1.7 + z * 2.1);
  h += depth * lumps(x, z) * 0.3 + smoothstep(-z, 14, 70) * 3 - smoothstep(z, 4, 14) * 0.4;
  const d = pathDistance(x, z);
  if (d < 2) h -= depth * ((1 - smoothstep(d, 0.9, 2)) * 0.14 + 0.07 * Math.exp(-((d - 0.7) ** 2) * 22)); // iki tekerlek izi
  h += smoothstep(-z, 44, 85) * (3.2 * Math.sin(x * 0.043 + 1) + 1.6 * Math.sin(x * 0.11 + z * 0.05)); // uzak sırtlar
  for (const [cx, cz, r] of craters) {
    const k = Math.hypot(x - cx, z - cz) / r;
    if (k < 1.8) h += 0.1 * Math.exp(-((k - 1.1) ** 2) * 12) - 0.42 * smoothstep(1 - k, 0, 0.8);
  }
  return h;
}

// --- görüş hattı: siperdeki göz ile düşman yeri arasına kalıcı engel girmez ---
const SIGHT = 15; // bir siperden yanlara bu kadar metre içindeki düşmanlar hesaba katılır
function crosses(ax, ay, az, bx, by, bz, o, margin) {
  const dx = bx - ax, dz = bz - az;
  const t = clamp(((o.x - ax) * dx + (o.z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(ax + dx * t - o.x, az + dz * t - o.z) < o.r + margin && ay + (by - ay) * t < o.top + 0.08;
}
function sightLines(spot) {
  const out = [], by = groundY(spot.x, spot.z) + Math.min(spot.h, 1.5);
  for (const [cx] of COVERS) if (Math.abs(cx - spot.x) <= SIGHT) for (const dx of [0, 0.55]) out.push([cx + dx, groundY(cx) + 1.5, 0, spot.x, by, spot.z]);
  return out;
}
// Tümsek de engeldir; 0.12 pay krater kenarı için.
const buried = ([ax, ay, az, bx, by, bz]) => { for (let k = 0.04; k < 1; k += 0.012) if (groundY(lerp(ax, bx, k), lerp(az, bz, k)) + (k < 0.93 ? 0.12 : 0.03) > lerp(ay, by, k)) return true; return false; };
const blocks = (line, o, margin) => o.z > line[5] + 0.3 && crosses(...line, o, margin);

function placeEnemies() {
  const spots = [], cars = VEHICLES.map((v) => ({ x: v.x, z: v.z, r: 1.2, top: 9 }));
  [-12, -20, -30, -42].forEach((row, j) => {
    for (let i = 0; i < 20; i++) {
      const roll = (i * 7 + j * 3) % 10; // sabit karışım: 6 ağaç, 2 kütük, 2 çukur
      const spot = roll < 6 ? { w: range(0.44, 0.58), h: range(5, 8), material: 'trunk' }
        : roll < 8 ? { w: range(1.7, 2.3), h: range(0.95, 1.15), material: 'log' } : { w: 2.4, h: 0.55, material: null };
      for (let tries = 0; tries < 60; tries++) {
        spot.x = -12 + (i + (j % 2) * 0.5) * 8 + jit(1.6 + tries * 0.06);
        spot.z = row + jit(j ? 1.8 : 1);
        if (!spot.material) craters.push([spot.x, spot.z, 1.7]); // hat, çukurun dibine göre ölçülür
        const lines = sightLines(spot);
        if (pathDistance(spot.x, spot.z) > (spot.material === 'trunk' ? 1.6 : 0) && !lines.some((l) => buried(l) || cars.some((c) => blocks(l, c, 0.1)))
          && !spots.some((s) => Math.hypot(s.x - spot.x, s.z - spot.z) < 3)) { spots.push(spot); break; }
        if (!spot.material) craters.pop();
      }
    }
  });
  return spots.filter((s) => !sightLines(s).some(buried)); // sonradan gelen çukurun kenarı eski hattı kapatmış olabilir
}

// --- dokular ---
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  // Döşenebilir olsun diye her öğe komşu kopyalarıyla çizilir.
  draw(g, w, h, (paint) => { for (const ox of [0, -w, w]) for (const oy of [0, -h, h]) { g.save(); g.translate(ox, oy); paint(); g.restore(); } });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Kömürleşmiş çam kabuğu: boyuna levhalar, aralarında derin çatlak. */
const barkTexture = () => canvasTexture(256, 512, (g, w, h, tile) => {
  g.fillStyle = '#8b8781'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w, y = rnd() * h, pw = range(9, 26), ph = range(24, 80), tone = Math.floor(range(95, 190)), a = range(0.25, 0.7);
    const pts = Array.from({ length: 9 }, (_, k) => [Math.cos(k / 9 * TAU) * pw * range(0.35, 0.6), Math.sin(k / 9 * TAU) * ph * range(0.4, 0.6)]);
    tile(() => {
      g.beginPath(); pts.forEach(([px, py], k) => g[k ? 'lineTo' : 'moveTo'](x + px, y + py)); g.closePath();
      g.fillStyle = `rgba(${tone},${tone - 4},${tone - 9},${a})`; g.fill();
      g.strokeStyle = 'rgba(12,10,9,.75)'; g.lineWidth = 2.6; g.stroke();
    });
  }
  for (let i = 0; i < 500; i++) {
    const x = rnd() * w, y = rnd() * h, l = range(8, 50), b = jit(5), dark = rnd() < 0.7, a = range(0.15, 0.5);
    tile(() => { g.strokeStyle = dark ? `rgba(10,8,7,${a})` : `rgba(225,220,210,${a * 0.5})`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b, y + l / 2, x, y + l); g.stroke(); });
  }
});

/** Orman tabanı: iğne yaprak, çürük yaprak, kömür kırığı. Alfa örtüyü verir. */
const litterTexture = () => canvasTexture(1024, 1024, (g, w, h, tile) => {
  for (let i = 0; i < 900; i++) {
    const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, s = range(8, 21), c = [[92, 62, 36], [70, 46, 28], [116, 82, 48], [54, 40, 29], [38, 31, 26]][Math.floor(rnd() * 5)], k = range(0.35, 0.6);
    tile(() => {
      g.translate(x, y); g.rotate(a);
      g.fillStyle = 'rgba(8,6,4,.7)'; g.beginPath(); g.ellipse(2, 3, s, s * k, 0, 0, TAU); g.fill();
      g.fillStyle = `rgb(${c})`; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * 0.2, -s * k * 1.7, s, 0); g.quadraticCurveTo(-s * 0.1, s * k * 1.6, -s, 0); g.fill();
      g.strokeStyle = 'rgba(20,13,8,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke();
    });
  }
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, l = range(12, 34), t = range(0.5, 1.35), b = jit(5), black = rnd() < 0.35;
    tile(() => {
      g.translate(x, y); g.rotate(a);
      g.strokeStyle = black ? 'rgba(14,12,10,.9)' : `rgba(${118 * t},${82 * t},${48 * t},.9)`; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l / 2, b, l, 0); g.moveTo(0, 0); g.quadraticCurveTo(l / 2, b + 3, l * 0.95, 5); g.stroke();
    });
  }
});

/** Uzak ağaç hattı: yalnızca silüet, sis rengini shader verir. */
const lineTexture = () => canvasTexture(2048, 512, (g, w, h, tile) => {
  for (let i = 0; i < 74; i++) {
    const x = (Math.floor(rnd() * 9) + 0.5 + jit(0.42)) * w / 9 + jit(30), top = h * clamp((rnd() < 0.35 ? range(0.45, 0.75) : range(0.1, 0.4)) + 0.16 * Math.sin(x / w * TAU * 2 + 1), 0.04, 0.85), r = range(2, 5), lean = jit(22);
    const twigs = Array.from({ length: 26 }, () => [range(0.05, 0.8), (rnd() < 0.5 ? -1 : 1) * range(5, 30), range(-5, 12)]);
    tile(() => {
      g.fillStyle = g.strokeStyle = '#fff';
      g.beginPath(); g.moveTo(x - r, h); g.lineTo(x + lean - r * 0.35, top + 6); g.lineTo(x + lean, top); g.lineTo(x + lean + r * 0.4, top + 10); g.lineTo(x + r, h); g.fill();
      for (const [k, l, dy] of twigs) { const bx = lerp(x + lean, x, k), by = lerp(top, h, k); g.lineWidth = 1.7 - k; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + l * (0.35 + k), by + dy); g.stroke(); }
    });
  }
});

// --- geometri: ağaçların hepsi farklı, bu yüzden kopyalanmaz; dilim başına tek ağda birleşir ---
const CHAR = [0.085, 0.08, 0.076], ASH = [0.23, 0.215, 0.195], RAW = [0.42, 0.29, 0.17];
const mixed = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

class Soup {
  position = []; normal = []; uv = []; color = []; index = [];
  vertex(p, n, u, v, c) { this.position.push(p.x, p.y, p.z); this.normal.push(n.x, n.y, n.z); this.uv.push(u, v); this.color.push(...c); return this.position.length / 3 - 1; }
  mesh(material) {
    const geo = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) if (this[name].length) geo.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
    geo.setIndex(this.index);
    return new THREE.Mesh(geo, material);
  }
}

const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3(), REF = new THREE.Vector3();
/** Noktalar boyunca boru. broken: ucun kıymık boyu; flare: dipte kök kabarması; color(k): boy oranına göre renk. */
function tube(soup, pts, radii, sides, color, { broken = 0, flare = 0 } = {}) {
  const last = pts.length - 1, turns = Math.max(1, Math.round(radii[0] * TAU / 0.7)), twist = rnd() * TAU, lobe = 3 + Math.floor(rnd() * 3);
  let run = rnd(), prev = -1;
  REF.set(0, 0, 0)[Math.abs(T.subVectors(pts[1], pts[0]).normalize().y) > 0.7 ? 'x' : 'y'] = 1;
  const ring = (at, r, c, v, spike) => {
    A.crossVectors(T, REF).normalize(); B.crossVectors(T, A);
    const first = soup.position.length / 3;
    for (let i = 0; i <= sides; i++) {
      const a = (i % sides) / sides * TAU + twist, bump = 1 + 0.09 * Math.sin(a * 3 + v * 2) + flare * Math.exp(-v * 4.5) * (0.5 + 0.5 * Math.cos(a * lobe)) * (at === pts[0] || spike === undefined ? 1 : 0);
      N.copy(A).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      P.copy(at).addScaledVector(N, r * bump);
      if (spike) P.addScaledVector(T, spike[i % sides]);
      soup.vertex(P, N, i / sides * turns, run + v / 1.4, c);
    }
    if (prev >= 0) for (let i = 0; i < sides; i++) soup.index.push(prev + i, prev + i + 1, first + i, prev + i + 1, first + i + 1, first + i);
    prev = first;
  };
  let along = 0;
  const pointed = radii[last] === 0; // uç tek noktada biter
  for (let i = 0; i <= last; i++) {
    T.subVectors(pts[Math.min(i + 1, last)], pts[Math.max(i - 1, 0)]).normalize();
    if (i) along += pts[i].distanceTo(pts[i - 1]);
    if (pointed && i === last) {
      const tip = soup.vertex(pts[i], T, 0.5, run + along / 1.4, color(1));
      for (let k = 0; k < sides; k++) soup.index.push(prev + k, prev + k + 1, tip);
    } else ring(pts[i], radii[i], color(i / last), along);
  }
  if (broken) {
    const spike = Array.from({ length: sides }, (_, i) => broken * (rnd() < 0.35 ? range(0.6, 1) : range(0.02, 0.35)) * (i % 2 ? 1 : 0.7));
    ring(pts[last], radii[last] * 0.86, mixed(CHAR, RAW, range(0.2, 0.75)), along + broken * 0.5, spike);
    const tip = prev, mid = soup.vertex(P.copy(pts[last]).addScaledVector(T, -0.05), T, 0, 0, mixed(CHAR, RAW, 0.35));
    for (let i = 0; i < sides; i++) soup.index.push(tip + i, tip + i + 1, mid);
  }
}

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Kırık, sarkık dal. */
function branch(soup, from, angle, len, r, droop, forks, tone) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const mid = v3(from.x + dx * len * 0.5, from.y + len * (0.1 - droop * 0.25) + jit(0.05), from.z + dz * len * 0.5);
  const end = v3(from.x + dx * len + jit(len * 0.12), from.y - len * droop, from.z + dz * len + jit(len * 0.12));
  if (forks < 0 || len < 0.45) tube(soup, [from, end], [r, 0], 3, () => tone); // uzakta tek parça
  else tube(soup, [from, mid, end], [r, r * 0.7, 0], 3, () => tone);
  for (let i = 0; i < forks; i++) branch(soup, mid.clone().lerp(end, rnd() * 0.7), angle + (i % 2 ? 1 : -1) * range(0.5, 1), len * range(0.3, 0.5), r * 0.45, droop + jit(0.3), -1, tone);
}

/** Ayakta yanmış çam. detail 1 yakın, 0 uzak. */
function pine(soup, x, z, h, r, detail, lean = 0.05) {
  const y = groundY(x, z), snapped = rnd() < 0.42, a = rnd() * TAU, tilt = rnd() * lean * h, bow = jit(0.25), segs = detail ? 6 : 3;
  const top = snapped ? h * range(0.4, 0.72) : h, pts = [], radii = [];
  for (let i = 0; i <= segs; i++) {
    const k = detail && i === 1 ? 0.06 : i / segs, e = k * top / h;
    pts.push(v3(x + Math.cos(a) * tilt * e + Math.sin(e * 5 + a) * bow * e, y - 0.15 + top * k, z + Math.sin(a) * tilt * e));
    radii.push(r * (1 - 0.86 * e) * (1 + jit(0.05)));
  }
  const bare = rnd() < 0.3 ? range(0.3, 0.7) : 0; // kabuğu dökülmüş gövde kül rengi
  tube(soup, pts, radii, detail ? 8 : 4, (k) => mixed(CHAR, ASH, clamp(bare * smoothstep(k, 0.1, 0.6) + (k > 0.9 ? 0.2 : 0), 0, 1)), { broken: snapped ? range(0.5, 1.4) : 0.3, flare: detail ? 1.1 : 0.4 });
  const n = Math.round((detail ? 21 : 10) * top / h * range(0.7, 1.3)), tone = mixed(CHAR, ASH, rnd() * 0.3);
  for (let i = 0; i < n; i++) {
    const k = range(0.2, 0.98), f = k * segs, j = Math.min(segs - 1, Math.floor(f));
    if (detail && j === 0) continue;
    const from = pts[j].clone().lerp(pts[j + 1], f - j), rr = lerp(radii[j], radii[j + 1], f - j);
    const len = (rnd() < 0.35 ? range(0.15, 0.4) : range(0.6, 2.2)) * (1.25 - 0.75 * k * top / h);
    branch(soup, from, rnd() * TAU, len, Math.min(rr * 0.5, 0.012 + len * 0.02), range(-0.1, 0.55), detail ? +(len > 0.8) : -1, tone);
  }
}

/** Toprağa girip çıkan kökler. */
function roots(soup, x, z, r, n, reach) {
  for (let i = 0; i < n; i++) {
    let a = i / n * TAU + jit(0.5);
    const pts = [], radii = [], len = reach * range(0.6, 1.2);
    let px = x + Math.cos(a) * r * 0.6, pz = z + Math.sin(a) * r * 0.6;
    for (let k = 0; k <= 4; k++) {
      pts.push(v3(px, groundY(px, pz) + (k ? 0.035 * Math.sin(k * 2.1 + i) - 0.012 * k : r * 0.55), pz));
      radii.push(r * 0.3 * (1 - k / 4));
      a += jit(0.45); px += Math.cos(a) * len / 4; pz += Math.sin(a) * len / 4;
    }
    tube(soup, pts, radii, 3, () => mixed(CHAR, ASH, 0.25));
  }
}

function stump(soup, x, z, r, h) {
  const y = groundY(x, z);
  tube(soup, [v3(x, y - 0.12, z), v3(x, y + h * 0.35, z), v3(x + jit(0.05), y + h * 0.65, z)], [r, r * 0.86, r * 0.8], 11, () => CHAR, { broken: h * 0.45, flare: 0.8 });
}

/** Devrik ağaç: zemini izler, bir ucu kıymık, üstünde kırık dallar. */
function fallen(soup, x, z, a, len, r, detail = 1) {
  const pts = [], radii = [], n = 6;
  for (let i = 0; i <= n; i++) {
    const k = i / n, px = x + Math.cos(a) * len * (k - 0.5), pz = z + Math.sin(a) * len * (k - 0.5);
    radii.push(r * (1 - 0.5 * k)); pts.push(v3(px, 0, pz));
  }
  // Kütük bükülmez: iki ucun zeminini birleştiren doğruya oturur, tümseğe gömülür.
  const y0 = groundY(pts[0].x, pts[0].z) + r * 0.7, y1 = groundY(pts[n].x, pts[n].z) + r * 0.45;
  pts.forEach((p, i) => { p.y = lerp(y0, y1, i / n) + jit(0.015); });
  tube(soup, pts, radii, detail ? 10 : 6, (k) => mixed(CHAR, ASH, 0.35 * Math.sin(k * 3)), { broken: range(0.3, 0.8) });
  for (let i = 0; i < (detail ? 9 : 4); i++) {
    const k = range(0.25, 0.95), from = pts[0].clone().lerp(pts[n], k), l = range(0.2, 0.75);
    branch(soup, from, a + (rnd() < 0.5 ? 1 : -1) * range(0.6, 1.5), l, 0.022, range(-0.9, -0.1), 1, CHAR);
  }
  if (detail) { // sökülmüş kök tablası
    const foot = pts[0];
    for (let i = 0; i < 9; i++) { const b = i / 9 * TAU; const l = r * range(1.3, 2.3); tube(soup, [foot, v3(foot.x - Math.cos(a) * 0.15 + Math.sin(a) * Math.cos(b) * l * 0.6, foot.y + Math.sin(b) * l * 0.6, foot.z - Math.sin(a) * 0.15 - Math.cos(a) * Math.cos(b) * l * 0.6), v3(foot.x - Math.cos(a) * range(0.1, 0.5) + Math.sin(a) * Math.cos(b) * l, foot.y + Math.sin(b + 0.2) * l, foot.z - Math.sin(a) * 0.3 - Math.cos(a) * Math.cos(b) * l)], [r * 0.45, r * 0.22, 0], 4, () => mixed(CHAR, RAW, 0.12)); }
  }
}

function shrub(soup, x, z, h) {
  const y = groundY(x, z);
  for (let i = 0; i < 6; i++) { const a = rnd() * TAU, s = range(0.12, 0.5) * h; tube(soup, [v3(x, y - 0.03, z), v3(x + Math.cos(a) * s * 0.4, y + h * range(0.4, 0.6), z + Math.sin(a) * s * 0.4), v3(x + Math.cos(a) * s * 1.4, y + h * range(0.7, 1), z + Math.sin(a) * s * 1.4)], [0.011, 0.007, 0], 3, () => CHAR); }
}

function rockGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.5, 1), p = geo.attributes.position, d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i);
    d.multiplyScalar(1 + 0.3 * Math.sin(d.x * 9 + 1) * Math.sin(d.y * 11) + 0.2 * Math.sin(d.z * 13));
    p.setXYZ(i, d.x, d.y, d.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Orta damarından katlı, kıvrık kuru yaprak. */
function leafGeometry() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0.1, 0, 0, 0, 0, 0.55, 0.16, 0, 0.05, 0.13, 0.27, 0.02, 0.17, -0.25], 3));
  geo.setIndex([0, 3, 1, 1, 3, 2, 0, 1, 4, 1, 2, 4]);
  geo.computeVertexNormals();
  return geo;
}

/** Yanık ot öbeği. */
function tuftGeometry() {
  const position = [], index = [];
  for (let i = 0; i < 10; i++) {
    const a = rnd() * TAU, s = range(0.15, 0.6), h = range(0.45, 1), w = 0.022, ox = jit(0.1), oz = jit(0.1), c = Math.cos(a), d = Math.sin(a), b = position.length / 3;
    position.push(ox - d * w, 0, oz + c * w, ox + d * w, 0, oz - c * w, ox + c * s * 0.35 - d * w * 0.7, h * 0.7, oz + d * s * 0.35 + c * w * 0.7, ox + c * s * 0.35 + d * w * 0.7, h * 0.7, oz + d * s * 0.35 - c * w * 0.7, ox + c * s, h * range(0.6, 1), oz + d * s);
    index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// --- malzeme ekleri ---
/** shaders.js malzemesinin üstüne kod ekler; before: parçadan önce girecek kod. */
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

// Köz ışığı gerçek ışık değil: ışık sayısı değişmesin diye zemin ve kabuk shader'ında hesaplanır.
const EMBER = /* glsl */`
  uniform vec4 uEmbers[${EMBERS}]; // x, y, z, boy
  vec2 ember(vec3 p) { // x: çevreye vuran ışık, y: gövdenin kendisi
    vec2 sum = vec2(0.0);
    for (int i = 0; i < ${EMBERS}; i++) {
      vec4 e = uEmbers[i];
      vec3 d = p - vec3(e.x, clamp(p.y, e.y + 0.4, e.y + e.w), e.z);
      float q = dot(d, d), beat = 0.8 + 0.2 * sin(uTime * (2.1 + float(i) * 0.37) + float(i) * 2.0) * sin(uTime * 5.3 + float(i));
      sum.x += beat / (0.5 + q) * smoothstep(20.0, 2.0, q);
      sum.y += beat * smoothstep(0.55, 0.2, q) * smoothstep(e.w * 1.15, e.w * 0.3, p.y - e.y);
    }
    return sum;
  }`;

export function createForest(scene) {
  state = 7;
  craters = [];
  const group = new THREE.Group();
  scene.add(group);

  const enemySpots = placeEnemies();
  const lines = enemySpots.flatMap(sightLines), obstacles = [];
  const free = (o, margin = 0.2) => !lines.some((l) => blocks(l, o, margin));
  const taken = (x, z, gap) => obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < gap) || enemySpots.some((s) => Math.hypot(s.x - x, s.z - z) < gap + s.w / 2)
    || VEHICLES.some((s) => Math.hypot(s.x - x, s.z - z) < 3.5);
  const open = (x, z) => pathDistance(x, z) < 1.7 + Math.min(2, -z * 0.03) || CLEARINGS.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r);

  // Yakın ağaçlar gölge atar ve dar dilimlenir, uzaklar geniş dilimde ve gölgesiz.
  const NEAR = 28, FAR = 56, near = new Map(), far = new Map(), floor = new Map();
  const soupAt = (x, z, low) => { // low: kök, dal kırığı, çalı; gölge atmaz
    const [map, size] = low ? [floor, 40] : z > -26 ? [near, NEAR] : [far, FAR], key = Math.floor((x - X0) / size);
    if (!map.has(key)) map.set(key, new Soup());
    return map.get(key);
  };

  const embers = [];
  const tree = (x, z, detail, tall = 1) => {
    const r = range(0.12, 0.22) * (rnd() < 0.2 ? 1.5 : 1), h = range(9, 17) * tall;
    if (taken(x, z, 1.3) || !free({ x, z, r, top: 99 })) return false;
    pine(soupAt(x, z), x, z, h, r, detail, rnd() < 0.12 ? 0.3 : 0.05);
    if (detail && z > -24) roots(soupAt(x, z, true), x, z, r, 5, r * 6);
    obstacles.push({ x, z, r, top: 99 });
    return true;
  };
  const scatter = (count, tries, make) => { for (let n = 0; n < count && tries > 0; tries--) if (make()) n++; };

  // Köz ağaçları önce: patika kenarında, görünür yerlerde.
  for (const [ex, ez] of [[17, -19], [41, -15], [61, -17], [76, -25], [98, -16], [119, -21]]) scatter(1, 400, () => {
    const x = ex + jit(3.5), z = ez + jit(3), r = range(0.2, 0.26);
    if (taken(x, z, 1.5) || !free({ x, z, r, top: 99 })) return false;
    pine(soupAt(x, z), x, z, range(9, 13), r, 1, 0.08);
    roots(soupAt(x, z, true), x, z, r, 6, 1.3);
    obstacles.push({ x, z, r, top: 99 });
    embers.push(new THREE.Vector4(x, groundY(x, z), z, range(1.6, 3.6)));
    return true;
  });
  scatter(85, 6000, () => { const x = range(-16, 146), z = range(-45, -12); return !open(x, z) && tree(x, z, z > -30 ? 1 : 0); });
  for (const [a, b] of [[-62, -17], [147, 196]]) scatter(60, 900, () => { const x = range(a, b), z = range(-45, -3); return tree(x, z, z > -12 && Math.abs(x - 64) < 95 ? 1 : 0); });
  scatter(290, 6000, () => { const x = range(X0, X1), z = -46 - 20 * rnd() ** 0.8; return !(pathDistance(x, z) < 3) && Math.sin(x * 0.23 + z * 0.1) + Math.sin(x * 0.09 + 2) > -0.9 * rnd() + 0.1 && tree(x, z, 0, 0.9 + 0.5 * Math.sin(x * 0.17 + z * 0.3) * Math.sin(x * 0.06)); });

  // Devrik ağaç, kütük, çalı: görüş hattının altında kalan alçak parçalar
  const lying = (x, z, a, len, r, detail) => {
    const body = Array.from({ length: 7 }, (_, i) => { const px = x + Math.cos(a) * len * (i / 6 - 0.5), pz = z + Math.sin(a) * len * (i / 6 - 0.5); return { x: px, z: pz, r, top: groundY(px, pz) + r * 1.8 }; });
    if (body.some((o) => o.z > -3.4 || taken(o.x, o.z, 0.8) || !free(o))) return false;
    fallen(soupAt(x, z), x, z, a, len, r, detail);
    obstacles.push(...body);
    return true;
  };
  scatter(15, 500, () => lying(range(-12, 142), range(-10, -4.5), jit(0.6) + (rnd() < 0.5 ? Math.PI : 0), range(4, 8), range(0.17, 0.27), 1));
  scatter(34, 900, () => lying(range(-30, 160), range(-46, -13), rnd() * TAU, range(6, 12), range(0.16, 0.26), 0));
  scatter(46, 1500, () => {
    const x = range(-20, 150), z = -3.6 - 28 * rnd() ** 1.5, r = range(0.15, 0.3), h = range(0.45, 1), o = { x, z, r: r + 0.05, top: groundY(x, z) + h * 1.1 };
    if (pathDistance(x, z) < 1.6 || taken(x, z, 1.2) || !free(o)) return false;
    stump(soupAt(x, z), x, z, r, h);
    roots(soupAt(x, z, true), x, z, r, 6, r * 4.5);
    obstacles.push(o);
    return true;
  });
  scatter(150, 1500, () => { const x = range(-20, 150), z = -3.2 - 20 * rnd() ** 1.4; return pathDistance(x, z) > 1.3 && (shrub(soupAt(x, z, true), x, z, range(0.3, 0.75)), true); });
  // Yerdeki dal kırıkları ve kökler: kameranın dibinde görünen ayrıntı
  for (let i = 0; i < 420; i++) {
    const x = range(-20, 150), z = lerp(2.6, -8, rnd() ** 1.2), a = rnd() * TAU, l = range(0.12, 0.6), r = range(0.006, 0.02), q = v3(x + Math.cos(a) * l, 0, z + Math.sin(a) * l), m = v3((x + q.x) / 2 + jit(0.05), 0, (z + q.z) / 2 + jit(0.05));
    q.y = groundY(q.x, q.z) + 0.012; m.y = groundY(m.x, m.z) + r + 0.015;
    tube(soupAt(x, z, true), [v3(x, groundY(x, z) + r * 0.6, z), m, q], [r, r * 0.85, 0], 3, () => mixed(CHAR, rnd() < 0.3 ? RAW : ASH, 0.4));
  }
  for (let x = -14; x < 146; x += range(4, 8)) roots(soupAt(x, -3, true), x, range(-4.2, -2.6), 0.1, 5, 1.5);

  const uTime = { value: 0 }, uEmbers = { value: embers };
  while (embers.length < EMBERS) embers.push(new THREE.Vector4(0, -99, 0, 0.1));

  const map = barkTexture();
  const bark = extend(new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 5, roughness: 0.82, vertexColors: true }),
    { uEmbers, uTime, uNoise: { value: noiseTexture } }, `uniform sampler2D uNoise;\nuniform float uTime;\n${EMBER}`, {
    roughnessmap_fragment: /* glsl */`
      // Kir dünya konumundan değil kabuk uv'sinden: yatık kütükte şerit olmasın.
      vec4 soot = texture2D(uNoise, vMapUv * vec2(0.5, 0.23));
      diffuseColor.rgb *= mix(0.32, 1.1, smoothstep(0.32, 0.66, soot.r));`,
    metalnessmap_fragment: 'roughnessFactor -= 0.34 * smoothstep(0.45, 0.62, soot.a);',
    lights_fragment_begin: 'material.specularF90 = 0.25;', // arkadan gelen ay kömürü griye boyamasın
    emissivemap_fragment: /* glsl */`
      vec2 heat = ember(vFogWorld);
      float crack = smoothstep(0.13, 0.02, texture2D(map, vMapUv).r) * smoothstep(0.44, 0.62, texture2D(uNoise, vec2(vFogWorld.x + vFogWorld.z, vFogWorld.y * 0.6 - uTime * 0.012) * 0.7).r);
      totalEmissiveRadiance += heat.y * crack * vec3(2.4, 0.36, 0.035) + heat.x * diffuseColor.rgb * vec3(0.9, 0.3, 0.07) * (1.0 - step(0.01, heat.y));`,
  });
  const ground = mudMaterial(uTime);
  ground.vertexColors = true; // r: patika
  extend(ground, { uEmbers, uLitter: { value: litterTexture() } }, `uniform sampler2D uLitter;\n${EMBER}`, {
    roughnessmap_fragment: /* glsl */`
      vec2 duffP = vFogWorld.xz;
      vec4 duffA = texture2D(uNoise, duffP * 0.071 + 0.2), duffB = texture2D(uNoise, duffP.yx * 0.43);
      float trod = vColor.r;
      puddle *= smoothstep(0.50, 0.60, texture2D(uNoise, duffP * 0.027 + 0.4).r + 0.10 * trod); // su yalnızca birkaç çanakta birikir
      float duff = smoothstep(0.36, 0.56, duffA.r * 0.55 + duffB.a * 0.45 + 0.05) * (1.0 - trod * 0.85) * (1.0 - puddle);
      vec4 litter = texture2D(uLitter, duffP * 0.62 + (duffA.gb - 0.5) * 0.3);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.034, 0.024, 0.015) * (0.5 + duffB.r), duff * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, litter.rgb * (0.35 + 0.75 * duffB.r), litter.a * clamp(duff + 0.12 * (1.0 - puddle), 0.0, 1.0));
      float cinder = smoothstep(0.50, 0.64, texture2D(uNoise, duffP * 0.031 + 0.6).a * 0.7 + duffB.r * 0.3) * (1.0 - puddle) * (1.0 - trod);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.072, 0.071, 0.069) * (0.4 + 1.1 * duffB.a), cinder * 0.55);
      wetness *= 1.0 - 0.55 * duff;`,
    emissivemap_fragment: 'totalEmissiveRadiance += ember(vFogWorld).x * (diffuseColor.rgb + 0.004) * vec3(0.30, 0.080, 0.016);',
  });

  const small = []; // uzaktan seçilmeyen ayrıntı; update yalnızca oyuncunun çevresindekini çizdirir
  for (const [soups, cast] of [[near, true], [far, false], [floor, false]]) for (const soup of soups.values()) {
    const mesh = soup.mesh(bark);
    mesh.castShadow = cast;
    mesh.receiveShadow = soups !== far;
    group.add(mesh);
    if (soups === floor) small.push(mesh);
  }
  const terrain = buildGround(group, ground);

  // --- kopyalanan küçük parçalar ---
  const KINDS = {
    rock: { size: 70, geo: rockGeometry(), mat: grimy(new THREE.MeshStandardMaterial({ color: 0x45443f, roughness: 0.85 }), uTime) },
    leaf: { size: 35, geo: leafGeometry(), mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }) },
    tuft: { size: 47, geo: tuftGeometry(), mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }) },
  };
  const chunks = new Map(), quat = new THREE.Quaternion(), euler = new THREE.Euler(), scale = new THREE.Vector3(), tint = new THREE.Color();
  const put = (kind, x, y, z, sx, sy, sz, rx, ry, rz, rgb) => {
    const key = `${kind}:${Math.floor((x - X0) / KINDS[kind].size)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push([new THREE.Matrix4().compose(v3(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), scale.set(sx, sy, sz)), rgb]);
  };
  for (let i = 0; i < 170; i++) {
    const x = range(-24, 154), z = lerp(2.8, -24, rnd() ** 1.3), s = z > -3.2 ? range(0.05, 0.17) : range(0.08, 0.55), k = range(0.6, 1.2);
    put('rock', x, groundY(x, z) + s * 0.08, z, s * range(0.9, 1.4), s * 0.75, s, rnd() * 3, rnd() * 3, 0, [k, k, k * 0.96]);
  }
  const LEAVES = [[0.10, 0.058, 0.026], [0.07, 0.038, 0.018], [0.14, 0.085, 0.036], [0.045, 0.03, 0.02], [0.10, 0.045, 0.02]];
  for (let i = 0; i < 4600; i++) {
    const x = range(-24, 154), z = lerp(2.9, -8.5, rnd() ** 1.15), s = range(0.05, 0.115);
    if (rnd() < 0.7 && Math.sin(x * 1.3 + z) + Math.sin(z * 1.9 - x * 0.6) < 0.1) continue; // öbek öbek
    put('leaf', x, groundY(x, z) + 0.004, z, s, s, s, jit(0.35), rnd() * TAU, jit(0.35), LEAVES[Math.floor(rnd() * 5)]);
  }
  for (let i = 0; i < 620; i++) {
    const x = range(-24, 154), z = -2.4 - 17 * rnd() ** 1.5, s = range(0.16, 0.44), k = range(0.5, 1.1);
    if (pathDistance(x, z) < 1.2 || Math.sin(x * 0.7 + z * 0.5) + Math.sin(z * 0.8 - x * 0.3) < -0.2) continue;
    put('tuft', x, groundY(x, z) - 0.02, z, s, s, s, jit(0.15), rnd() * TAU, jit(0.15), [0.085 * k, 0.07 * k, 0.042 * k]);
  }
  for (const [key, own] of chunks) {
    const { geo, mat } = KINDS[key.split(':')[0]], mesh = new THREE.InstancedMesh(geo, mat, own.length);
    own.forEach(([matrix, rgb], i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, tint.setRGB(...rgb)); });
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    group.add(mesh);
    small.push(mesh);
  }
  for (const mesh of small) if (!mesh.boundingSphere) { mesh.geometry.computeBoundingSphere(); mesh.boundingSphere = mesh.geometry.boundingSphere; }

  // Ufukta üç silüet katmanı; sis her birini biraz daha yutar.
  const strip = lineTexture();
  strip.wrapT = THREE.ClampToEdgeWrapping;
  for (const [z, h, span, shift] of [[-69, 17, 62, 0], [-84, 21, 74, 0.37], [-102, 26, 90, 0.71]]) {
    const geo = new THREE.PlaneGeometry(420, h), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 420 / span + shift);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: strip, color: 0x0c0d0c, transparent: true, depthWrite: false }));
    mesh.position.set((X0 + X1) / 2, 2.2 + h / 2, z);
    mesh.renderOrder = -1;
    group.add(mesh);
  }

  const props = [
    ...VEHICLES,
    ...[[5.5, -6.2], [28.5, -9.5], [52.3, -5.6], [76.5, -8.4], [92.5, -5.8], [117, -9]].map(([x, z], i) => ({ type: 'crate', x, z, rot: i * 1.1 })),
    ...[[12.5, -8.5], [36, -7], [60, -9.4], [69, -14.5], [84.4, -6.4], [108.5, -7.6], [124.5, -15.5]].map(([x, z], i) => ({ type: 'barrel', x, z, rot: i * 0.8 })),
  ];
  const corpseSpots = [[4.2, -2.6, 0.5], [12.4, 1.2, 2.6], [20.3, -3.4, 4.1], [28.4, -2.2, 1.2], [44.8, -3.1, 5.4], [52.2, 1.3, 0.3], [60.4, -2.7, 3.3],
    [68.3, -5.2, 1.7], [76.4, -2.4, 4.8], [92.2, 1.2, 2.1], [100.6, -4, 0.8], [116.5, -2.8, 3.8], [124.6, -3.6, 5.7]].map(([x, z, rot]) => ({ x, z, rot }));

  return {
    id: 'forest', name: 'Burnt Forest', length: COVERS.at(-1)[0], start: START, ...terrain,
    coverSpots: COVERS.map(([x, w, h, material]) => ({ x, w, h, material })),
    enemySpots, props, corpseSpots,
    obstacles, // {x, z, r, top}: yalnızca denetim için (dev/forest.html)
    update(dt, t, focusX) {
      uTime.value = t % 3600;
      for (const mesh of small) mesh.visible = Math.abs(mesh.boundingSphere.center.x - focusX) < mesh.boundingSphere.radius + 20;
    },
    setVisible(on) { group.visible = on; },
  };
}

function buildGround(group, material) {
  const tiles = [];
  const zs = [12, 8, 6, 5, 4.2, 3.6, 3.1, 2.6, 2.2, 1.8, 1.4, 1, 0.6, 0.2, -0.2, -0.6, -1, -1.4, -1.9, -2.4, -3, -3.6, -4.2, -4.9, -5.7, -6.5, -7.4, -8.4, -9.5, -10.6, -11.4, -12.2, -13,
    -14.2, -15.6, -17.2, -18.6, -19.6, -20.6, -21.8, -23.5, -25.5, -27.5, -29, -30.2, -31.4, -33.5, -36.5, -39.5, -41.5, -43.5, -47, -53, -62, -75, -92, -112];
  const SIZE = 35, SEG = 34, e = 0.08, n = new THREE.Vector3(), p = new THREE.Vector3();
  for (let x0 = X0; x0 < X1; x0 += SIZE) {
    const soup = new Soup();
    zs.forEach((z, j) => {
      for (let i = 0; i <= SEG; i++) {
        const x = x0 + i * SIZE / SEG;
        n.set(groundY(x - e, z) - groundY(x + e, z), 2 * e, groundY(x, z - e) - groundY(x, z + e)).normalize();
        const lane = 0.75 * smoothstep(z, -1.4, -0.2) * (1 - smoothstep(z, 1, 2.2)), trod = Math.max(lane, (1 - smoothstep(pathDistance(x, z), 0.9, 2.1)) * smoothstep(-z, -1, 2));
        soup.vertex(p.set(x, groundY(x, z), z), n, 0, 0, [trod, 0, 0]);
        if (j && i) { const b = j * (SEG + 1) + i, a = b - SEG - 1; soup.index.push(a - 1, a, b, a - 1, b, b - 1); }
      }
    });
    const mesh = soup.mesh(material);
    mesh.receiveShadow = true;
    group.add(mesh);
    tiles.push(mesh.geometry);
  }
  return deformGround(groundY,tiles,X0,SIZE);
}
