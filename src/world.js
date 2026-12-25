import { deformGround } from './craters.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { grimy, mudMaterial, noiseTexture } from './shaders.js';

const LENGTH = 160, START = 80, X0 = -48, X1 = 208;
const NEAR_CHUNK = 26, FAR_CHUNK = 64; // görünmeyen parçalar çizilmesin diye her şey x'te dilimlenir
const FAR_Z = -11; // bunun ötesi gölge atmaz ve sade geometri kullanır
const TRENCH_Z = -47; // karşı siper hattı
const EYE_Y = 1.5, FIELD = 12; // görüş hattı denetimi: göz yüksekliği ve yandaki en uzak hedef
const TAU = Math.PI * 2;
const { clamp, lerp, smoothstep } = THREE.MathUtils;

// Dünya her açılışta aynı: oyuncu yeri tanır.
let state = 20;
const rnd = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const range = (a, b) => a + (b - a) * rnd();
const jit = (a) => (rnd() - 0.5) * 2 * a;

const COVERS = [
  [16.5, 2.0, 1.2, 'sandbag'], [24.5, 1.7, 1.2, 'wood'], [32, 2.2, 1.15, 'sandbag'], [40.5, 1.6, 1.25, 'concrete'],
  [48, 2.1, 1.2, 'sandbag'], [56.5, 1.8, 1.2, 'wood'], [64, 2.3, 1.15, 'sandbag'], [72, 1.7, 1.2, 'wood'],
  [80, 2.4, 1.2, 'sandbag'], [88.5, 1.7, 1.25, 'concrete'], [96, 2.0, 1.2, 'sandbag'], [103.5, 1.8, 1.2, 'wood'],
  [112, 2.2, 1.15, 'sandbag'], [120, 1.7, 1.25, 'concrete'], [127.5, 2.1, 1.2, 'sandbag'], [136, 1.8, 1.2, 'wood'], [143.5, 2.2, 1.2, 'sandbag'],
];

// Düşman yerleri dört sırada; sıra başına ~8 m aralık, 10 m'ye toplam ~5 yer düşer.
const ENEMIES = [];
for (const [z, first] of [[-12, 6], [-20, 2], [-30, 8], [-42, 4]]) {
  for (let x = first; x < 158; x += range(7, 9)) {
    const material = [null, 'sandbag', 'wood', 'sandbag', 'concrete', 'sandbag', 'wood', null][Math.floor(rnd() * 8)];
    // Krater: h, çukurun dibinden kenarın biraz üstüne kadar
    ENEMIES.push({ x: x + jit(0.6), z: z + jit(1.4), w: material ? range(1.4, 2.2) : 2.2, h: material ? range(0.95, 1.15) : 0.95, material });
  }
}

// x, z, yarıçap, derinlik
const CRATERS = ENEMIES.filter((e) => !e.material).map((e) => [e.x, e.z, 1.7, 0.42]);
for (let tries = 0; tries < 900 && CRATERS.length < 74; tries++) {
  const z = -4.6 - 39 * rnd() ** 0.8, r = range(0.7, 1.3) + (rnd() < 0.35 ? range(0.6, 1.9) : 0), x = range(-25, 185);
  if (z + r * 1.5 > -3.2) continue;
  if (ENEMIES.some((e) => Math.hypot(e.x - x, e.z - z) < r * 1.5 + e.w / 2 + 0.3)) continue;
  if (CRATERS.some(([cx, cz, cr]) => Math.hypot(cx - x, cz - z) < (r + cr) * 0.95)) continue;
  CRATERS.push([x, z, r, r * range(0.26, 0.34)]);
}

function lumps(x, z) {
  return Math.sin(x * 0.83 + z * 0.41) * Math.sin(z * 0.97 - x * 0.27) * 0.5
    + Math.sin(x * 1.9 - z * 1.3 + 2) * 0.2 + Math.sin(x * 0.31 + 4) * Math.sin(z * 0.23 + 1) * 0.7;
}

/** Şeridin önündeki alçak toprak set; siperlerin önünde iyice alçalır ki delikten de görünsün. */
function bank(x) {
  let near = 1;
  for (const [cx, w] of COVERS) near = Math.min(near, smoothstep(Math.abs(x - cx), w / 2, w / 2 + 1.3));
  return 0.14 + near * (0.2 + 0.09 * Math.sin(x * 0.9) + 0.05 * Math.sin(x * 2.3));
}

function groundY(x, z = 0) { // şeritte x boyunca en büyük eğim ~0.12
  const far = smoothstep(-z, 3, 9);
  let h = (0.16 * Math.sin(x * 0.21) + 0.09 * Math.sin(x * 0.53 + 1) + 0.028 * Math.sin(x * 1.3 + 2)) * (1 - 0.5 * far);
  if (z > -0.5) return h - 0.055 * Math.exp(-(((z - 0.95) / 0.22) ** 2)) + 0.07 * smoothstep(z, 1.2, 3.5) * lumps(x, z * 1.4);
  h += bank(x) * Math.exp(-(((z + 2.35) / 0.5) ** 2));
  h += far * lumps(x, z) * 0.2;
  // Arazi karşıya doğru yükselir: 40 m'deki asker ufka sıkışmaz, zemin tepsi gibi görünür.
  if (z < -8) h += 1.9 * (Math.min(-z - 8, 60) / 38) ** 1.25;
  h += 0.75 * Math.exp(-(((z - TRENCH_Z) / 1.3) ** 2)) * (0.75 + 0.25 * Math.sin(x * 0.6) * Math.sin(x * 0.23 + 1));
  for (const [cx, cz, r, depth] of CRATERS) {
    const dx = x - cx, dz = z - cz;
    if (Math.abs(dx) > r * 1.7 || Math.abs(dz) > r * 1.7) continue;
    const d = Math.hypot(dx, dz) / r;
    h += 0.10 * Math.min(r, 1.6) * Math.exp(-((d - 1.05) ** 2) * 16) - depth * smoothstep(1 - d, 0, 0.85);
  }
  return h;
}

// Her siperden görülmesi gereken hedeflere giden doğrular; sabit engeller bunların dışına yerleştirilir.
const SIGHTS = COVERS.flatMap(([x]) => ENEMIES.filter((e) => Math.abs(e.x - x) <= FIELD)
  .map((e) => ({ x, y: groundY(x) + EYE_Y, tx: e.x, ty: groundY(e.x, e.z) + e.h, tz: e.z })));

/** (x, z)'ye yarıçapı ve boyu verilen bir cisim konsa hiçbir görüş hattını kesmez ve hiçbir yere değmez mi? */
function isFree(x, z, radius, height) {
  const top = groundY(x, z) + height;
  return !ENEMIES.some((e) => Math.hypot(e.x - x, e.z - z) < radius + e.w / 2 + 0.3)
    && !SIGHTS.some((s) => {
      const near = Math.min(1, (z + radius) / s.tz), far = (z - radius) / s.tz;
      if (near >= 1 && z + radius < s.tz) return false;
      for (const k of [near, z / s.tz, Math.min(far, 1)]) if (k > 0 && k <= 1 && Math.abs(lerp(s.x, s.tx, k) - x) < radius + 0.25 && lerp(s.y, s.ty, k) < top) return true;
      return false;
    });
}

const TAKEN = [];
/** Verilen aralıkta boş bir yer arayıp ayırır; bulamazsa null. */
function claim(x0, x1, z0, z1, radius, height) {
  for (let i = 0; i < 250; i++) {
    const x = range(x0, x1), z = range(z0, z1);
    if (isFree(x, z, radius, height) && !TAKEN.some((t) => Math.hypot(t.x - x, t.z - z) < radius + t.radius)
      && !CRATERS.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r * 0.9 + radius * 0.5)) { TAKEN.push({ x, z, radius }); return { x, z }; }
  }
  return null;
}


const PROPS = [];
for (const [type, count, z0, z1, radius, height] of [['vehicle', 4, -38, -16, 2.2, 1.9], ['barrel', 13, -43, -10, 0.5, 0.95], ['crate', 9, -43, -10, 0.55, 0.6]]) {
  for (let i = 0; i < count; i++) {
    const spot = claim(10 + i * 142 / count, 10 + (i + 1) * 142 / count, z0, z1, radius, height);
    if (spot) PROPS.push({ type, x: spot.x, z: spot.z, rot: rnd() * TAU });
  }
}

const CORPSES = [[21, 1.7, 0.4], [60.4, 2.1, 2.7], [84.2, 1.9, 3.4], [116, 1.8, 5.6]].map(([x, z, rot]) => ({ x, z, rot }));
for (let i = 0; i < 9; i++) CORPSES.push({ x: 12 + i * 16 + jit(5), z: range(-34, -4.5), rot: rnd() * TAU });

// --- dokular ---
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const woodTexture = () => canvasTexture(512, 128, (g, w, h) => {
  g.fillStyle = '#a39a8c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const y = rnd() * h, dark = rnd() < 0.7;
    g.strokeStyle = dark ? `rgba(30,24,18,${range(0.08, 0.4)})` : `rgba(215,205,190,${range(0.05, 0.22)})`;
    g.lineWidth = range(0.5, 2.2);
    g.beginPath(); g.moveTo(rnd() * w * 0.7 - 40, y);
    g.bezierCurveTo(w * 0.35, y + jit(5), w * 0.65, y + jit(5), w * range(0.5, 1.1), y + jit(4)); g.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const x = rnd() * w, y = range(20, h - 20);
    for (let r = 9; r > 1; r -= 2) { g.strokeStyle = `rgba(25,18,12,${0.75 - r * 0.05})`; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y, r * 1.9, r, 0, 0, TAU); g.stroke(); }
  }
  g.fillStyle = 'rgba(12,9,7,.9)';
  for (const x of [12, w - 12]) for (const y of [h * 0.28, h * 0.72]) { g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); }
});

const burlapTexture = () => canvasTexture(256, 128, (g, w, h) => {
  g.fillStyle = '#9a927e'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? '35,30,22' : '205,196,172'},${range(0.05, 0.3)})`;
    g.fillRect(x, y, ((x + y) / 3) % 2 ? 3 : 2, 2);
  }
  g.strokeStyle = 'rgba(30,24,16,.8)'; g.lineWidth = 2; g.setLineDash([5, 4]);
  g.beginPath(); g.moveTo(w * 0.93, 0); g.lineTo(w * 0.93, h); g.stroke();
});

// --- parça geometrileri ---
/** Ucuz temas gölgesi: parçanın alt yüzü koyu, üstü açık; üst üste dizilince aralar seçilir. */
function shadeUnder(geo, dark) {
  const p = geo.attributes.position, color = [];
  for (let i = 0; i < p.count; i++) { const k = lerp(dark, 1.15, smoothstep(p.getY(i), -0.5, 0.35)); color.push(k, k, k); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geo;
}

/** Kenarları yontuk kutu: düz kutu gibi durmasın diye köşeler hafif kaçık. */
function roughBox(amount, sx = 1) {
  const geo = new THREE.BoxGeometry(1, 1, 1, sx, 1, 1), p = geo.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const id = `${p.getX(i).toFixed(2)},${p.getY(i)},${p.getZ(i)}`;
    if (!seen.has(id)) seen.set(id, [jit(amount * 0.35), jit(amount), jit(amount)]);
    const o = seen.get(id);
    p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function bagGeometry(around, rows) {
  const geo = new THREE.SphereGeometry(1, around, rows), p = geo.attributes.position;
  const pow = (n, e) => Math.sign(n) * Math.abs(n) ** e;
  for (let i = 0; i < p.count; i++) {
    const x = pow(p.getX(i), 0.42), y = pow(p.getY(i), 0.6), z = pow(p.getZ(i), 0.5);
    const pinch = 1 - 0.22 * Math.abs(x) ** 5;
    p.setXYZ(i, x * 0.5, y * 0.5 * pinch - 0.07 * (1 - x * x) * (1 - y), z * 0.5 * pinch);
  }
  geo.computeVertexNormals();
  return geo;
}

function rockGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.5, 0), p = geo.attributes.position, d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i);
    d.multiplyScalar(1 + 0.3 * Math.sin(d.x * 9 + 1) * Math.sin(d.y * 11) + 0.2 * Math.sin(d.z * 13));
    p.setXYZ(i, d.x, d.y, d.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function ironGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 26, 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.5) * 13 * Math.PI) * 0.028 + jit(0.006));
  geo.computeVertexNormals();
  return geo;
}

/** Yanmış ağaç: dalları kırık, tepesi kopuk. Boyu yaklaşık 1; yerleştirirken ölçeklenir. */
function treeGeometry(lean, spread, depth = 4) {
  const parts = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const grow = (from, dir, len, radius, depth) => {
    const to = from.clone().addScaledVector(dir, len), tip = radius * (depth ? 0.66 : 0.15);
    const geo = new THREE.CylinderGeometry(tip, radius, len, depth > 1 ? 6 : 3, 1, true);
    parts.push(geo.applyMatrix4(m.compose(from.clone().lerp(to, 0.5), q.setFromUnitVectors(up, dir), one)));
    if (!depth) return;
    const kids = depth > 3 ? 3 : 2 + (rnd() < 0.55);
    for (let i = 0; i < kids; i++) {
      const wild = i ? spread : spread * 0.35;
      const next = dir.clone().add(new THREE.Vector3(jit(wild), range(-0.1, 0.3), jit(wild * 0.7))).normalize();
      grow(i ? from.clone().lerp(to, range(0.55, 0.95)) : to, next, len * range(0.55, 0.85), tip * (i ? 0.6 : 0.95), depth - 1);
    }
  };
  grow(new THREE.Vector3(0, -0.04, 0), new THREE.Vector3(lean, 1, 0).normalize(), 0.36, 0.032, depth);
  return mergeGeometries(parts);
}

/** Yıkık cephe: pencereleri boş, üst kenarı dişli. */
function ruinGeometry(w, h, depth, floors) {
  const top = [];
  let y = h * range(0.55, 1);
  for (let x = 0; x <= w + 0.01; x += w / Math.ceil(w / 0.7)) { top.push([x, y]); if (rnd() < 0.55) y = clamp(y + jit(h * 0.16), h * 0.3, h); }
  const shape = new THREE.Shape();
  shape.moveTo(0, -1); shape.lineTo(w, -1);
  for (const [x, ty] of top.reverse()) { shape.lineTo(x, ty); shape.lineTo(x - range(0.3, 0.6), ty - range(-0.1, 0.35)); }
  const clear = (x) => Math.min(...top.filter(([tx]) => Math.abs(tx - x) < 1.6).map(([, ty]) => ty));
  const cols = Math.floor(w / 2.3), fh = 2.9;
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = (c + 0.5) * w / cols, y0 = f * fh + 0.9;
    if (y0 + 2.2 > clear(x) || rnd() < 0.12) continue;
    const hole = new THREE.Path();
    hole.moveTo(x - 0.5, y0); hole.lineTo(x - 0.5, y0 + 1.5); hole.lineTo(x + 0.5, y0 + 1.5 + jit(0.15)); hole.lineTo(x + 0.5, y0);
    shape.holes.push(hole);
  }
  const front = new THREE.ExtrudeGeometry(shape, { depth: 0.45, bevelEnabled: false });
  const side = new THREE.BoxGeometry(0.45, h * 0.62, depth).translate(rnd() < 0.5 ? 0.2 : w - 0.2, h * 0.31 - 0.5, -depth / 2);
  const stub = new THREE.BoxGeometry(0.45, h * 0.35, depth * 0.7).translate(w * range(0.3, 0.7), h * 0.17 - 0.5, -depth / 2);
  return mergeGeometries([front, side.toNonIndexed(), stub.toNonIndexed()]).translate(-w / 2, 0, 0);
}

/** Yanıp kömürleşmiş kamyon: kasa kaburgaları, çökük kabin, jantlar. Uzunluğu z boyunca ~5 m. */
function wreckGeometry() {
  const parts = [], box = (w, h, d, x, y, z, rx = 0, rz = 0) => parts.push(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z).toNonIndexed());
  for (const x of [-0.45, 0.45]) box(0.12, 0.2, 5, x, 0.62, 0);
  box(1.9, 0.08, 2.9, 0, 0.78, -0.95, 0.02, 0.04);
  for (let i = 0; i < 4; i++) parts.push(new THREE.TorusGeometry(0.92, 0.035, 4, 9, Math.PI * (i === 1 ? 0.55 : 1)).translate(0, 0.95, -2.2 + i * 0.85).toNonIndexed());
  for (const x of [-0.93, 0.93]) box(0.05, 0.35, 2.8, x, 1.0, -0.95, 0, x * 0.12);
  box(1.75, 0.75, 0.08, 0, 1.15, 0.55); // kabin arkası
  for (const x of [-0.85, 0.85]) { box(0.08, 0.85, 0.08, x, 1.35, 1.35, -0.25); box(0.06, 0.6, 0.9, x, 0.95, 0.95, 0, x * 0.1); }
  box(1.8, 0.06, 0.95, 0.05, 1.68, 0.95, 0.16, 0.07);
  box(1.35, 0.5, 1.0, 0, 0.95, 1.95, 0.08);
  box(1.8, 0.14, 0.12, 0.05, 0.55, 2.55, 0, 0.09);
  for (const [x, z, y] of [[-0.88, 1.8, 0.36], [0.88, 1.8, 0.3], [-0.88, -1.5, 0.36], [0.88, -1.5, 0.36]]) parts.push(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 12).rotateZ(Math.PI / 2 + (x > 0 ? 0.12 : 0)).translate(x, y, z).toNonIndexed());
  return mergeGeometries(parts);
}

export function createWorld(scene) {
  state = 77;
  const root = new THREE.Group();
  root.name = 'trench';
  scene.add(root);
  const uTime = { value: 0 };
  const wood = grimy(new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x86765f, roughness: 0.82, vertexColors: true }), uTime);
  wood.bumpMap = wood.map; wood.bumpScale = 3;
  const burlap = grimy(new THREE.MeshStandardMaterial({ map: burlapTexture(), color: 0x9a8f70, roughness: 0.9, vertexColors: true }), uTime);
  burlap.bumpMap = burlap.map; burlap.bumpScale = 3;
  const iron = grimy(new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.6, metalness: 0.55, side: THREE.DoubleSide }), uTime);
  const char = grimy(new THREE.MeshStandardMaterial({ color: 0x16130f, roughness: 0.75 }), uTime);
  const stone = grimy(new THREE.MeshStandardMaterial({ color: 0x3c3a35, roughness: 0.85 }), uTime);
  const dirt = grimy(new THREE.MeshStandardMaterial({ color: 0x2b241b, roughness: 0.6 }), uTime);
  const ripple = noiseTexture.clone(); // aynı veri, ayrı kaydırma
  ripple.repeat.set(2, 2);
  const water = new THREE.MeshStandardMaterial({ color: 0x0b0d0b, roughness: 0.13, bumpMap: ripple, bumpScale: 0.6 });

  // Tekrarlanan parçalar: tür başına matris toplanır, sonunda dilimlenmiş InstancedMesh'e döner.
  const KINDS = {
    plank: { geo: shadeUnder(roughBox(0.05, 2), 0.4), mat: wood, cast: true },
    log: { geo: shadeUnder(new THREE.CylinderGeometry(0.5, 0.56, 1, 8), 0.6), far: shadeUnder(new THREE.CylinderGeometry(0.5, 0.56, 1, 5, 1, true), 0.6), mat: wood, cast: true },
    bag: { geo: shadeUnder(bagGeometry(10, 6), 0.12), far: shadeUnder(bagGeometry(7, 4), 0.12), mat: burlap, cast: true },
    sheet: { geo: ironGeometry(), mat: iron },
    clod: { geo: rockGeometry(), mat: dirt },
    pool: { geo: new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), mat: water },
    wreck: { geo: wreckGeometry(), mat: char },
    treeA: { geo: treeGeometry(0.12, 0.95), mat: char },
    treeB: { geo: treeGeometry(-0.22, 0.75), mat: char },
    treeC: { geo: treeGeometry(0.05, 1.3), mat: char },
    treeFar: { geo: treeGeometry(0.1, 1, 3), mat: char },
  };
  const batches = new Map();
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), euler = new THREE.Euler(), size = new THREE.Vector3();
  const put = (kind, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, shade = range(0.6, 1.15)) => {
    const matrix = new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), size.set(sx, sy, sz));
    const far = z < FAR_Z, id = `${kind} ${far ? 'far' : 'near'} ${Math.floor((x - X0) / (far ? FAR_CHUNK : NEAR_CHUNK))}`;
    if (!batches.has(id)) batches.set(id, { kind: KINDS[kind], far, list: [] });
    batches.get(id).list.push({ matrix, shade });
  };
  const wire = []; // tel ve kablolar: çizgi parçaları

  const terrain = buildGround(root, mudMaterial(uTime));
  buildLane(put);
  buildBank(put, wire);
  buildField(put, wire);
  buildEnemyLine(put, wire);
  buildRuins(root, stone);

  const tint = new THREE.Color();
  for (const { kind, far, list } of batches.values()) {
    const mesh = new THREE.InstancedMesh((far && kind.far) || kind.geo, kind.mat, list.length);
    list.forEach((it, i) => { mesh.setMatrixAt(i, it.matrix); mesh.setColorAt(i, tint.setScalar(it.shade)); });
    mesh.computeBoundingSphere();
    mesh.castShadow = !far && !!kind.cast;
    mesh.receiveShadow = !far;
    root.add(mesh);
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  root.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x0b0c0b })));

  return {
    id: 'trench',
    name: 'Siper hattı',
    length: LENGTH,
    start: START,
    ...terrain,
    coverSpots: COVERS.map(([x, w, h, material]) => ({ x, w, h, material })),
    enemySpots: ENEMIES.map((e) => ({ ...e })),
    props: PROPS.map((p) => ({ ...p })),
    corpseSpots: CORPSES.map((c) => ({ ...c })),
    update(dt, t) {
      uTime.value = t % 3600;
      ripple.offset.set(t * 0.013 % 1, t * 0.021 % 1);
    },
    setVisible(on) { root.visible = on; },
  };
}

function buildGround(root, material) {
  const tiles = [];
  const zs = [10, 7.5, 6, 5, 4.2, 3.5, 2.9, 2.4, 2, 1.65, 1.35, 1.15, 0.95, 0.75, 0.5, 0.2, -0.2, -0.7, -1.1, -1.4, -1.65, -1.9, -2.15, -2.4, -2.65, -2.95, -3.3, -3.8];
  while (zs.at(-1) > -48) zs.push(zs.at(-1) - clamp(-zs.at(-1) * 0.075, 0.42, 1.5));
  zs.push(-50, -53, -57, -62, -70, -82, -110);
  const SEG = 30, W = 19.7, step = W / SEG, count = Math.ceil((X1 - X0) / W), n = new THREE.Vector3();
  for (let c = 0; c < count; c++) {
    const position = [], normal = [], index = [];
    zs.forEach((z, j) => {
      for (let i = 0; i <= SEG; i++) {
        const x = X0 + c * W + i * step, e = 0.08;
        position.push(x, groundY(x, z), z);
        n.set(groundY(x - e, z) - groundY(x + e, z), 2 * e, groundY(x, z - e) - groundY(x, z + e)).normalize();
        normal.push(n.x, n.y, n.z);
        if (j && i) { const b = j * (SEG + 1) + i, a = b - SEG - 1; index.push(a - 1, a, b, a - 1, b, b - 1); }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    root.add(mesh);
    tiles.push(geo);
  }
  return deformGround(groundY, tiles, X0, W);
}

/** Yatık çuval sırası; eksikler ve kaymalarla. */
function bagRow(put, x0, x1, lift, z, missing = 0, scale = 1) {
  for (let x = x0 + range(0, 0.2); x < x1 - 0.2;) {
    const len = range(0.48, 0.62) * scale, mid = x + len / 2;
    if (rnd() >= missing) put('bag', mid, groundY(mid, z) + lift + jit(0.015), z + jit(0.05), len * 1.09, range(0.215, 0.255) * scale, range(0.34, 0.42) * scale, jit(0.08), jit(0.14), jit(0.07));
    x += len;
  }
}

/** Yürüme şeridi ve kameranın altındaki zemin: her şey yassı, kamerayı kapatmaz. */
function buildLane(put) {
  for (const [a, b] of [[-4, 9], [13, 28], [31, 45], [47.5, 53], [59, 77], [79, 92], [95, 108], [113, 124], [126, 147], [151, 164]]) {
    for (let x = a; x < b; x += 0.215) {
      if (rnd() < 0.13) continue;
      put('plank', x, groundY(x) - rnd() * 0.014, 0.1 + jit(0.06), range(0.13, 0.17), 0.04, range(1.0, 1.25), jit(0.02), jit(0.07), jit(0.05));
    }
  }
  for (let i = 0; i < 520; i++) { // ezik toprak ve taş
    const x = range(-6, 166), z = rnd() < 0.5 ? range(0.7, 4.5) : range(-1.6, -0.5), s = 0.04 + 0.16 * rnd() ** 3;
    put('clod', x, groundY(x, z) + s * 0.1, z, s * 1.4, s * 0.7, s * 1.2, rnd(), rnd() * 3);
  }
  for (let x = 2; x < 160; x += range(4, 9)) { // yarı gömülü tahta ve boş çuval
    const z = range(1.1, 3.4), y = groundY(x, z);
    if (rnd() < 0.6) put('plank', x, y + 0.015, z, range(0.6, 1.6), 0.16, 0.035, Math.PI / 2 + jit(0.06), 0, rnd() * 3);
    else put('bag', x, y + 0.03, z, 0.62, 0.11, 0.42, jit(0.1), rnd() * 3, jit(0.1));
  }
}

/** Şeridin önündeki alçak set: yer yer tahta kaplama, çuval, kısa kazık. En çok ~0.85 m. */
function buildBank(put, wire) {
  for (let i = 0; i <= COVERS.length; i++) {
    const a = i ? COVERS[i - 1][0] + 1.7 : 4, b = i < COVERS.length ? COVERS[i][0] - 1.7 : 156, kind = i % 4;
    if (kind !== 2) {
      for (let row = 0; row < 2; row++) for (let x = a; x < b - 0.5;) {
        const len = Math.min(range(1.1, 2.6), b - x);
        if (rnd() > 0.18) put('plank', x + len / 2, groundY(x + len / 2, -1.8) + 0.02 + row * 0.19, -1.78 + jit(0.03), len, 0.18, 0.035, jit(0.1), jit(0.02), jit(0.03));
        x += len;
      }
      for (let x = a + 0.2; x < b; x += range(1.2, 2)) put('log', x, groundY(x, -1.7) + 0.2, -1.7, 0.09, range(0.65, 0.9), 0.09, jit(0.12), rnd() * 3, jit(0.12));
    }
    if (kind !== 1) {
      const x0 = a + range(0, 1), x1 = b - range(0, 1);
      bagRow(put, x0, x1, 0.05, -2.25, 0.04);
      if (kind === 0) bagRow(put, x0 + 0.5, x1 - 0.9, 0.23, -2.3, 0.08);
    } else for (let k = 0; k < 7; k++) {
      const x = range(a, b), z = range(-2.8, -1.6);
      put('bag', x, groundY(x, z) + 0.06, z, 0.56, 0.18, 0.36, jit(0.3), rnd() * 3, jit(0.3));
    }
  }
}

/** Dikenli tel: gevşek helezon + dikenler. */
function wireCoil(wire, x0, x1, z, radius) {
  let prev = null;
  for (let a = 0; ; a += TAU / 9) {
    const x = x0 + a * 0.066 + 0.07 * Math.sin(a * 0.37);
    if (x > x1) return;
    const r = radius * (0.86 + 0.16 * Math.sin(a * 0.23));
    const p = [x + Math.cos(a) * 0.18, groundY(x, z) + radius * 0.8 + Math.sin(a) * r, z + Math.cos(a) * r];
    if (prev) wire.push(...prev, ...p);
    if (z > -14 && rnd() < 0.35) wire.push(p[0] - 0.03, p[1] - 0.025, p[2], p[0] + 0.03, p[1] + 0.025, p[2]);
    prev = p;
  }
}

function sagging(wire, a, b, sag) {
  for (let i = 0; i < 12; i++) for (const k of [i / 12, (i + 1) / 12])
    wire.push(lerp(a[0], b[0], k), lerp(a[1], b[1], k) - sag * 4 * k * (1 - k), lerp(a[2], b[2], k));
}

/** Boş arazi: su dolu çukurlar, tel, kırık ağaç, enkaz. Sabit cisimler görüş hatlarının dışına konur. */
function buildField(put, wire) {
  for (const [x, z, r, depth] of CRATERS) {
    if (r > 1.25 && r !== 1.7) put('pool', x, groundY(x, z) + depth * 0.45, z, r * 0.8, 1, r * 0.8, 0, rnd() * TAU, 0, 1);
    for (let i = 0; i < 4 + r * 3; i++) {
      const a = rnd() * TAU, d = r * range(0.85, 1.6), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, s = range(0.08, 0.3);
      put('clod', cx, groundY(cx, cz) + s * 0.1, cz, s * 1.2, s * 0.7, s, rnd(), rnd() * 3);
    }
  }
  // Tel sıraları kesik kesik: görüşü kapatmaz, araziye derinlik verir
  for (const [z, r] of [[-6.4, 0.24], [-15.8, 0.3], [-25.5, 0.32], [-36, 0.34]]) {
    for (let x = range(-20, -10); x < 180;) {
      const end = x + range(7, 18), zz = z + jit(0.9);
      wireCoil(wire, x, end, zz, r);
      let last = null;
      for (let px = x; px < end; px += range(2.4, 3.8)) {
        const top = range(0.55, 0.85), tilt = jit(0.25), y = groundY(px, zz);
        if (!isFree(px, zz, 0.05, top + 0.1)) continue;
        put('log', px, y + top / 2 - 0.1, zz, 0.06, top + 0.2, 0.06, jit(0.15), 0, tilt, 0.6);
        const p = [px - Math.sin(tilt) * top, y + top - 0.1, zz];
        if (last) sagging(wire, last, p, range(0.05, 0.2));
        last = p;
      }
      x = end + range(2, 6);
    }
  }
  for (let i = 0; i < 6; i++) { // eski enkazlar (patlamaz; patlayan araçlar props'ta)
    const spot = claim(-5 + i * 28, 23 + i * 28, -40, -15, 1.9, 1.75);
    if (spot) put('wreck', spot.x, groundY(spot.x, spot.z) - 0.12, spot.z, 1, 1, 1, jit(0.08), rnd() * TAU, jit(0.12), 1);
  }
  for (let i = 0; i < 34; i++) { // kırık gövdeler: ince, tepesiz
    const x0 = -24 + i * 6, spot = claim(x0, x0 + 7, -43, -9, 0.22, 6);
    if (!spot) continue;
    const { x, z } = spot, h = range(0.9, 4.2), lean = jit(0.16);
    if (rnd() < 0.55) {
      put('log', x, groundY(x, z) + h / 2 - 0.15, z, range(0.2, 0.32), h, range(0.2, 0.32), jit(0.1), rnd() * 3, lean, 0.22);
      put('log', x + jit(1.2), groundY(x, z) + 0.12, z + jit(0.8), 0.17, range(1.4, 3), 0.17, Math.PI / 2 + jit(0.06), 0, rnd() * 3, 0.22);
    } else { const s = range(3.2, 5.5); put(['treeA', 'treeB', 'treeC'][i % 3], x, groundY(x, z), z, s, s, s, 0, rnd() * TAU, lean, 1); }
  }
  for (let i = 0; i < 260; i++) {
    const x = range(-20, 180), z = range(-44, -3.4), s = 0.06 + 0.3 * rnd() ** 3;
    put('clod', x, groundY(x, z) + s * 0.1, z, s * 1.5, s * 0.7, s, rnd(), rnd() * 3);
  }
}

/** ~47 m'deki karşı siper hattı ve gerisi. */
function buildEnemyLine(put, wire) {
  const z = TRENCH_Z;
  for (let x = -30; x < 190;) {
    const len = range(4, 11), end = x + len, pick = rnd();
    if (pick < 0.5) for (let r = 0; r < 2 + (rnd() < 0.5); r++) bagRow(put, x + r * 0.4, end - r * 0.6, 0.12 + r * 0.24, z + 0.1, 0.06, 1.35);
    else if (pick < 0.7) for (let sx = x + 0.5; sx < end; sx += range(0.8, 1.1)) put('sheet', sx, groundY(sx, z) + 0.35, z + 0.3, 1, range(0.8, 1.2), 1, jit(0.12), jit(0.1), jit(0.14));
    else if (pick < 0.88) for (let row = 0; row < 3; row++) put('plank', x + len / 2, groundY(x + len / 2, z) + 0.1 + row * 0.21, z + 0.35, len, 0.19, 0.05, 0, 0, jit(0.02));
    for (let px = x; px < end; px += range(2, 4)) put('log', px, groundY(px, z) + 0.45, z + 0.4, 0.11, range(1, 1.6), 0.11, jit(0.1), 0, jit(0.15), 0.5);
    x = end + range(0.3, 2.2);
  }
  for (let i = 0; i < 46; i++) { // arkada seyrek yanık orman
    const x = -45 + i * 5.4 + jit(3), tz = range(-68, -50), s = range(5, 9.5);
    put('treeFar', x, groundY(x, tz), tz, s * range(0.85, 1.2), s, s, 0, rnd() * TAU, jit(0.12), 1);
  }
  let last = null;
  for (let x = -40; x < 200; x += range(15, 20)) { // telgraf direkleri, bir kısmı devrik
    const pz = -54, h = 7.5, tilt = rnd() < 0.25 ? jit(0.45) : jit(0.07), y = groundY(x, pz), tx = x - Math.sin(tilt) * h * 0.92, ty = y + Math.cos(tilt) * h * 0.92;
    put('log', x - Math.sin(tilt) * h / 2, y + Math.cos(tilt) * h / 2, pz, 0.2, h, 0.2, 0, 0, tilt, 0.35);
    put('plank', tx, ty, pz, 1.7, 0.13, 0.13, 0, 0.25, tilt, 0.35);
    const upright = Math.abs(tilt) < 0.1;
    if (last && upright) for (const dx of [-0.7, 0.7]) sagging(wire, [last[0] + dx, last[1], pz], [tx + dx, ty, pz], range(0.7, 1.6));
    last = upright ? [tx, ty] : null;
  }
}

function buildRuins(root, material) {
  const parts = [];
  // x, z, genişlik, yükseklik, kat, dönüş
  for (const [x, z, w, h, floors, ry] of [[-36, -70, 14, 10, 3, 0.1], [-14, -64, 11, 9, 3, 0.15], [6, -76, 16, 14, 4, -0.1], [24, -60, 8, 6, 2, 0.2], [39, -82, 20, 18, 5, 0.08], [57, -62, 9, 10, 3, -0.2],
    [71, -58, 7, 5, 1, 0.3], [84, -78, 15, 13, 4, 0], [103, -61, 11, 8, 2, 0.15], [114, -84, 9, 22, 6, 0.05], [129, -59, 8, 7, 2, -0.25], [147, -74, 18, 15, 4, 0.1], [166, -63, 10, 9, 3, -0.1], [186, -78, 17, 13, 4, 0.1], [206, -66, 12, 9, 3, 0]])
    parts.push(ruinGeometry(w, h, w * 0.5, floors).rotateY(ry).translate(x, groundY(x, z), z));
  for (const [x, z, h, r] of [[30, -88, 27, 1.5], [96, -90, 16, 1.7], [155, -92, 30, 1.6]])
    parts.push(new THREE.CylinderGeometry(r * 0.68, r, h, 12, 1).toNonIndexed().translate(x, h / 2 + 2, z));
  root.add(new THREE.Mesh(mergeGeometries(parts), material));
}
