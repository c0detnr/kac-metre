import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { grimy, mudMaterial } from './shaders.js';

const LENGTH = 160, X0 = -36, X1 = 196;
const CHUNK = 19.4; // görünmeyen parçalar çizilmesin diye her şey x'te dilimlenir
const CHUNKS = Math.ceil((X1 - X0) / CHUNK);
const WALL_Z = -2.0;
const TAU = Math.PI * 2;
const { clamp, lerp, smoothstep } = THREE.MathUtils;

const ROOFS = [{ x0: 31.5, x1: 38 }, { x0: 77, x1: 85.5 }, { x0: 122.5, x1: 129 }];

const COVERS = [
  [5, 1.3, 1.15, 'sandbag'], [14, 1.1, 1.2, 'wood'], [22.5, 1.5, 1.1, 'sandbag'], [30, 1.2, 1.25, 'concrete'],
  [38.8, 1.2, 1.15, 'wood'], [49, 1.6, 1.1, 'sandbag'], [57, 1.0, 1.25, 'wood'], [66.5, 1.4, 1.15, 'concrete'],
  [75.5, 1.3, 1.1, 'sandbag'], [86.5, 1.2, 1.2, 'wood'], [97.5, 1.7, 1.1, 'sandbag'], [105.5, 1.1, 1.2, 'wood'],
  [113, 1.4, 1.2, 'concrete'], [121, 1.3, 1.15, 'sandbag'], [130.5, 1.2, 1.2, 'wood'], [141.5, 1.6, 1.15, 'sandbag'],
  [150, 1.3, 1.25, 'concrete'],
];

// x, z, yarıçap
const CRATERS = [
  [2, -7, 2.6], [11, -13, 4], [19, -5.6, 1.7], [27, -10, 3], [44, -6.2, 2.4], [52, -15, 5], [61, -8, 2.8], [70, -5.4, 1.6],
  [73, -19, 5.5], [92, -6.6, 2.7], [101, -12, 4.2], [109, -5.8, 1.9], [117, -9, 3], [134, -7, 2.8], [145, -14, 5], [155, -6, 2.2],
];

// Siper duvarı kesitleri: bitiş x'i, tür, duvar yüksekliği. Uzunluklar bilerek düzensiz.
const WALLS = [
  [-22, 'mud', 0.9], [-9, 'plank', 1.15], [1, 'plank', 1.3], [9.5, 'bags', 1.2], [16, 'plank', 1.05], [20.5, 'broken', 0.3], [27, 'mud', 0.95],
  [31.5, 'iron', 1.35], [38, 'dugout', 2.3], [43, 'bags', 1.15], [48.5, 'broken', 0.35], [59, 'plank', 1.25], [64, 'mud', 0.8],
  [71, 'iron', 1.2], [77, 'bags', 1.35], [85.5, 'dugout', 2.3], [90, 'mud', 1.0], [98, 'broken', 0.25], [107, 'plank', 1.35],
  [111, 'iron', 1.05], [118, 'mud', 0.75], [122.5, 'plank', 1.25], [129, 'dugout', 2.3], [137, 'bags', 1.05], [142, 'broken', 0.4],
  [153, 'plank', 1.2], [161, 'iron', 1.3], [173, 'mud', 0.9], [X1, 'plank', 1.1],
].map(([end, type, h], i, all) => ({ x0: i ? all[i - 1][0] : X0, x1: end, type, h }));

// Dünya her açılışta aynı: oyuncu yeri tanır, son ölen askerin metresi anlamlı kalır.
let state = 20;
const rnd = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const range = (a, b) => a + (b - a) * rnd();
const jit = (a) => (rnd() - 0.5) * 2 * a;

function groundY(x) { // en büyük eğim ~0.12
  return 0.16 * Math.sin(x * 0.21) + 0.09 * Math.sin(x * 0.53 + 1) + 0.028 * Math.sin(x * 1.3 + 2);
}

function lumps(x, z) {
  return Math.sin(x * 0.83 + z * 0.41) * Math.sin(z * 0.97 - x * 0.27) * 0.5
    + Math.sin(x * 1.9 - z * 1.3 + 2) * 0.25 + Math.sin(x * 0.31 + 4) * Math.sin(z * 0.23 + 1) * 0.7;
}

const wallAt = (x) => WALLS.find((w) => x < w.x1) ?? WALLS.at(-1);

function wallHeight(x) {
  const w = wallAt(x), i = WALLS.indexOf(w), k = 0.6;
  const prev = WALLS[i - 1]?.h ?? w.h, next = WALLS[i + 1]?.h ?? w.h;
  const own = w.h + 0.09 * Math.sin(x * 1.7) + 0.05 * Math.sin(x * 4.1);
  if (x - w.x0 < k) return lerp((prev + w.h) / 2, own, smoothstep(x - w.x0, 0, k));
  if (w.x1 - x < k) return lerp((next + w.h) / 2, own, smoothstep(w.x1 - x, 0, k));
  return own;
}

function landY(x, z) {
  const g = groundY(x);
  if (z > -1.4) {
    const front = smoothstep(z, 1.1, 3);
    return g + front * (lumps(x, z) * 0.16 - 0.1) - smoothstep(z, 4, 14) * 0.5;
  }
  const broken = wallAt(x).type === 'broken';
  const rise = smoothstep(-z, broken ? 1.4 : -WALL_Z, broken ? 3.9 : -WALL_Z + 0.28);
  const far = smoothstep(-z, 2.6, 6);
  let h = g + wallHeight(x) * rise + far * (lumps(x, z) * 0.42 + smoothstep(-z, 6, 70) * 1.3);
  // Sığınağın toprağı arkaya doğru iner
  if (h > g + 1.3) h -= (h - g - 1.2) * smoothstep(-z, 3.5, 8);
  for (const [cx, cz, r] of CRATERS) {
    const d = Math.hypot(x - cx, z - cz) / r;
    if (d < 1.7) h += r * (0.16 * Math.exp(-((d - 1) ** 2) * 14) - 0.30 * smoothstep(1 - d, 0, 0.9)) * smoothstep(-z, 2.6, 4);
  }
  return h;
}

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

function bagGeometry() {
  const geo = new THREE.SphereGeometry(1, 10, 6), p = geo.attributes.position;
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
  const geo = new THREE.IcosahedronGeometry(0.5, 1), p = geo.attributes.position, d = new THREE.Vector3();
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
function treeGeometry(lean, spread) {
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
  grow(new THREE.Vector3(0, -0.04, 0), new THREE.Vector3(lean, 1, 0).normalize(), 0.36, 0.032, 4);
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

export function createWorld(scene) {
  state = 20;
  const uTime = { value: 0 };
  const wood = grimy(new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x86765f, roughness: 0.82, vertexColors: true }), uTime);
  wood.bumpMap = wood.map; wood.bumpScale = 3;
  const burlap = grimy(new THREE.MeshStandardMaterial({ map: burlapTexture(), color: 0x9a8f70, roughness: 0.9, vertexColors: true }), uTime);
  burlap.bumpMap = burlap.map; burlap.bumpScale = 3;
  const iron = grimy(new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.6, metalness: 0.55, side: THREE.DoubleSide }), uTime);
  const char = grimy(new THREE.MeshStandardMaterial({ color: 0x16130f, roughness: 0.75 }), uTime);
  const stone = grimy(new THREE.MeshStandardMaterial({ color: 0x3c3a35, roughness: 0.85 }), uTime);
  const mud = mudMaterial(uTime);

  // Tekrarlanan parçalar: tür başına matris toplanır, sonunda dilimlenmiş InstancedMesh'e döner.
  const KINDS = {
    plank: { geo: shadeUnder(roughBox(0.05, 2), 0.4), mat: wood, cast: true },
    log: { geo: shadeUnder(new THREE.CylinderGeometry(0.5, 0.56, 1, 9), 0.6), mat: wood, cast: true },
    bag: { geo: shadeUnder(bagGeometry(), 0.12), mat: burlap, cast: true },
    sheet: { geo: ironGeometry(), mat: iron, cast: true },
    drum: { geo: new THREE.CylinderGeometry(0.5, 0.5, 1, 16), mat: iron, cast: true },
    rock: { geo: rockGeometry(), mat: stone, cast: false },
    clod: { geo: rockGeometry(), mat: grimy(new THREE.MeshStandardMaterial({ color: 0x2b241b, roughness: 0.6 }), uTime), cast: false },
    treeA: { geo: treeGeometry(0.12, 0.95), mat: char, cast: false },
    treeB: { geo: treeGeometry(-0.22, 0.75), mat: char, cast: false },
    treeC: { geo: treeGeometry(0.05, 1.3), mat: char, cast: false },
  };
  const items = Object.fromEntries(Object.keys(KINDS).map((k) => [k, []]));
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), euler = new THREE.Euler(), size = new THREE.Vector3();
  const put = (kind, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, shade = range(0.6, 1.15)) => {
    const matrix = new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), size.set(sx, sy, sz));
    items[kind].push({ x, matrix, shade });
  };
  const wire = []; // tel ve kablolar: çizgi parçaları

  buildGround(scene, mud);
  for (const w of WALLS) buildWall(w, put);
  for (const r of ROOFS) buildRoof(r, put, wire);
  buildLane(put);
  buildNoMansLand(put, wire);
  buildForeground(put, wire);
  buildRuins(scene, stone);

  const tint = new THREE.Color();
  for (const [kind, { geo, mat, cast }] of Object.entries(KINDS)) {
    for (let c = 0; c < CHUNKS; c++) {
      const own = items[kind].filter((it) => Math.min(CHUNKS - 1, Math.floor((it.x - X0) / CHUNK)) === c);
      if (!own.length) continue;
      const mesh = new THREE.InstancedMesh(geo, mat, own.length);
      own.forEach((it, i) => { mesh.setMatrixAt(i, it.matrix); mesh.setColorAt(i, tint.setScalar(it.shade)); });
      mesh.computeBoundingSphere();
      mesh.castShadow = cast;
      mesh.receiveShadow = !kind.startsWith('tree');
      scene.add(mesh);
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  const wires = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x0b0c0b }));
  scene.add(wires);

  // Tek gaz lambası ışığı vardır, en yakın sığınağa taşınır.
  const lamp = new THREE.PointLight(0xff9a45, 0, 9, 2);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.9, 0.5) }));
  scene.add(lamp, flame);

  const corpseSpots = [];
  for (const [x, z, rot] of [[18.2, -1.15, 0.4], [26.4, 1.25, 2.7], [46.2, -1.2, 3.4], [53.5, 1.3, 0.2], [71.2, -1.1, 5.6],
    [93.4, 1.2, 1.9], [95.1, -1.25, 3.0], [109.5, 1.3, 4.5], [117.3, -1.1, 0.9], [138.2, 1.25, 2.2], [146.4, -1.2, 5.9]]) corpseSpots.push({ x, z, rot });

  function update(dt, t, focusX) {
    uTime.value = t % 3600;
    let near = ROOFS[0];
    for (const r of ROOFS) if (Math.abs(r.x0 + r.x1 - 2 * focusX) < Math.abs(near.x0 + near.x1 - 2 * focusX)) near = r;
    const x = near.x0 + (near.x1 - near.x0) * 0.42, sway = Math.sin(t * 1.4) * 0.03;
    flame.position.set(x + sway, groundY(x) + 1.86, -1.5);
    lamp.position.set(x + sway, groundY(x) + 1.82, -1.25);
    lamp.intensity = 3.4 + 0.5 * Math.sin(t * 9) * Math.sin(t * 5.3) + 0.3 * Math.sin(t * 23);
  }
  update(0, 0, 0);

  return {
    length: LENGTH,
    groundY,
    coverSpots: COVERS.map(([x, w, h, material]) => ({ x, w, h, material })),
    roofs: ROOFS.map((r) => ({ ...r })),
    corpseSpots,
    update,
  };
}

function buildGround(scene, material) {
  const zs = [18, 13, 10, 8, 6.5, 5.2, 4.2, 3.4, 2.7, 2.1, 1.6, 1.1, 0.7, 0.35, 0, -0.35, -0.7, -1.1, -1.4, -1.75, -2, -2.07, -2.14, -2.21, -2.28,
    -2.5, -2.9, -3.4, -4, -4.6, -5.3, -6, -6.8, -7.7, -8.7, -10, -11.5, -13, -15, -17.5, -20.5, -24, -29, -36, -46, -60, -80, -110];
  const SEG = 42, step = CHUNK / SEG;
  for (let c = 0; c < CHUNKS; c++) {
    const position = [], normal = [], index = [], n = new THREE.Vector3();
    zs.forEach((z, j) => {
      for (let i = 0; i <= SEG; i++) {
        const x = X0 + c * CHUNK + i * step, y = landY(x, z), e = 0.06;
        position.push(x, y, z);
        n.set(landY(x - e, z) - landY(x + e, z), 2 * e, landY(x, z - e) - landY(x, z + e)).normalize();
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
    scene.add(mesh);
  }
}

/** Yatık çuval sırası; eksikler ve kaymalarla. */
function bagRow(put, x0, x1, y, z, missing = 0) {
  for (let x = x0 + range(0, 0.2); x < x1 - 0.2;) {
    const len = range(0.48, 0.62);
    if (rnd() >= missing) put('bag', x + len / 2, y + jit(0.015), z + jit(0.05), len * 1.09, range(0.215, 0.255), range(0.34, 0.42), jit(0.08), jit(0.14), jit(0.07));
    x += len;
  }
}

function buildWall({ x0, x1, type, h }, put) {
  const mid = (x0 + x1) / 2;
  if (type === 'plank') {
    for (let x = x0 + 0.3; x < x1; x += range(1.3, 1.9)) put('log', x, groundY(x) + h * 0.5 + 0.05, WALL_Z + 0.12, 0.11, h + range(0.15, 0.55), 0.11, jit(0.05), rnd() * 3, jit(0.05));
    for (let y = 0.1; y < h - 0.02; y += 0.205) {
      for (let x = x0; x < x1 - 0.5;) {
        const len = Math.min(range(1.6, 3.4), x1 - x);
        if (rnd() > 0.09) put('plank', x + len / 2, groundY(x + len / 2) + y, WALL_Z + range(0, 0.04), len, 0.19, 0.035, jit(0.06), jit(0.012), jit(0.018));
        x += len;
      }
    }
    // Siperliğin çuvalları düzensiz kümeler hâlinde
    for (let x = x0 + rnd(); x < x1 - 1;) {
      const len = Math.min(range(1.2, 3.6), x1 - x), rows = 1 + Math.floor(rnd() * 2.6);
      for (let r = 0; r < rows; r++) bagRow(put, x + r * 0.27, x + len - r * 0.27, groundY(x + len / 2) + h + 0.1 + r * 0.19, WALL_Z - 0.3, 0.05);
      x += len + range(0.3, 1.8);
    }
  } else if (type === 'bags') {
    for (let y = 0.1, r = 0; y < h + 0.25; y += 0.19, r++) {
      const cut = r > 4 ? range(0, 1.6) : 0;
      bagRow(put, x0 + cut + (r % 2) * 0.27, x1 - cut, groundY(mid) + y, WALL_Z + 0.14 - r * 0.035, r > 4 ? 0.2 : 0.02);
    }
  } else if (type === 'iron') {
    for (let x = x0 + 0.45; x < x1 - 0.2; x += range(0.75, 0.95)) put('sheet', x, groundY(x) + h * 0.5 + jit(0.06), WALL_Z + range(0.02, 0.1), 0.98, h + 0.25, 1, -0.05 + jit(0.05), jit(0.08), jit(0.07));
    for (let x = x0 + 0.6; x < x1; x += range(1.8, 2.6)) put('log', x, groundY(x) + h * 0.55, WALL_Z + 0.2, 0.1, h + 0.5, 0.1, jit(0.06), 0, jit(0.07));
    bagRow(put, x0 + range(0.3, 1.5), x1 - range(0.4, 2), groundY(mid) + h + 0.16, WALL_Z - 0.28, 0.12);
  } else if (type === 'mud') {
    for (let x = x0 + 0.5; x < x1; x += range(0.9, 2.4)) put('log', x, groundY(x) + h * 0.45, WALL_Z + 0.1, range(0.05, 0.09), h * range(0.9, 1.5), 0.07, jit(0.14), 0, jit(0.22));
    for (let i = 0; i < (x1 - x0) * 2; i++) { const x = range(x0, x1); put('clod', x, groundY(x) + 0.03, range(-1.95, -1.4), range(0.1, 0.35), range(0.08, 0.2), range(0.1, 0.3), rnd(), rnd() * 3); }
    bagRow(put, mid - range(0.8, 2), mid + range(0.5, 2), groundY(mid) + h + 0.08, WALL_Z - 0.35, 0.1);
  } else if (type === 'broken') {
    // Çökmüş kesit: dağılmış çuval, kırık tahta, toprak
    for (let i = 0; i < (x1 - x0) * 2.4; i++) {
      const x = range(x0, x1), z = range(-3.4, -1.35), y = landY(x, z);
      const pick = rnd();
      if (pick < 0.34) put('bag', x, y + 0.06, z, 0.55, 0.18, 0.36, jit(0.4), rnd() * 3, jit(0.4));
      else if (pick < 0.55) put('plank', x, y + range(0.05, 0.3), z, range(0.5, 1.7), 0.17, 0.035, jit(0.7), rnd() * 3, jit(0.7));
      else put('clod', x, y + 0.03, z, range(0.15, 0.5), range(0.12, 0.3), range(0.15, 0.4), rnd(), rnd() * 3);
    }
    for (const x of [x0 + 0.4, x1 - 0.4]) put('log', x, groundY(x) + 0.5, WALL_Z, 0.12, 1.4, 0.12, jit(0.3), 0, x < mid ? 0.35 : -0.3);
  }
}

function buildRoof({ x0, x1 }, put, wire) {
  const mid = (x0 + x1) / 2, g = groundY(mid), y = g + 2.36, len = x1 - x0;
  for (let h = 0.1; h < 2.3; h += 0.2) for (let x = x0; x < x1 - 0.3;) {
    const l = Math.min(range(1.8, 3.2), x1 - x);
    put('plank', x + l / 2, g + h, WALL_Z + range(0, 0.03), l, 0.19, 0.035, jit(0.04), 0, jit(0.01));
    x += l;
  }
  const posts = [x0 + 0.12, mid + jit(0.5), x1 - 0.12];
  for (const x of posts) put('log', x, groundY(x) + 1.13, -1.72, 0.17, 2.4, 0.17, 0, rnd() * 3, jit(0.02));
  // Ön direkler yalnızca iki uçta: şeridi kapatmaz
  for (const x of [posts[0], posts[2]]) put('log', x, groundY(x) + 1.13, 1.28, 0.16, 2.4, 0.16, 0, rnd() * 3, jit(0.03));
  for (const z of [-1.72, 1.28]) put('log', mid, y - 0.09, z, 0.19, len + 0.5, 0.19, 0, 0, Math.PI / 2 + 0.008);
  for (let x = x0 + 0.1; x < x1; x += 0.43) put('log', x + jit(0.05), y + 0.08, -0.25, range(0.14, 0.19), 3.6 + jit(0.12), 0.16, Math.PI / 2, 0, 0);
  put('plank', mid, y + 0.2, -0.3, len + 0.3, 0.06, 3.5, 0, 0, 0, 0.6);
  bagRow(put, x0 - 0.2, x1 + 0.2, y + 0.32, 1.25, 0.03);
  bagRow(put, x0 + 0.1, x1 - 0.1, y + 0.5, 1.1, 0.12);
  bagRow(put, x0 + range(0.6, 1.6), x1 - range(0.8, 2.2), y + 0.68, 0.95, 0.15);
  for (let x = x0 + 0.3; x < x1; x += 0.5) put('clod', x, y + 0.42, range(-0.7, 0.4), range(0.8, 1.2), range(0.4, 0.75), 1.5, 0, rnd() * 3);
  // İçerisi: ranza, sandık, lambanın teli
  put('plank', x1 - 1.35, g + 0.55, -1.6, 1.9, 0.05, 0.62); put('plank', x1 - 1.35, g + 1.3, -1.6, 1.9, 0.05, 0.62);
  for (const dx of [-2.25, -0.45]) put('plank', x1 + dx, g + 0.75, -1.32, 0.07, 1.5, 0.07);
  put('bag', x1 - 1.4, g + 0.66, -1.6, 1.5, 0.16, 0.5, 0, 0, 0, 0.5);
  crate(put, x0 + 1.15, g, -1.5, 0.75, 0.4);
  const lx = x0 + len * 0.42;
  wire.push(lx, g + 1.9, -1.5, lx, y, -1.5);
  put('drum', lx, groundY(lx) + 1.95, -1.5, 0.12, 0.03, 0.12);
}

function crate(put, x, y, z, w, h) {
  const ry = jit(0.3), c = Math.cos(ry), s = Math.sin(ry), shade = range(0.7, 1.1);
  put('plank', x, y + h / 2, z, w, h, 0.42, 0, ry, 0, shade * 0.75);
  for (const side of [-0.38, 0.38]) put('plank', x + (side * w) * c + 0.22 * s, y + h / 2, z - side * w * s + 0.22 * c, 0.07, h * 1.04, 0.03, 0, ry, 0, shade);
}

function buildLane(put) {
  // Tahta ızgara yol: yer yer batık, yer yer yok. Üstü groundY ile aynı hizada.
  for (const [a, b] of [[-14, -3], [1, 8], [15, 19], [28, 44], [55, 63], [76, 91], [99, 108], [119, 136], [146, 158]]) {
    for (let x = a; x < b; x += 0.215) {
      if (rnd() < 0.13) continue;
      put('plank', x, groundY(x) - rnd() * 0.014, 0.05 + jit(0.05), range(0.13, 0.17), 0.04, range(1.0, 1.2), jit(0.02), jit(0.07), jit(0.05));
    }
  }
  for (const [x, z] of [[3.4, -1.5], [12, -1.45], [25, -1.5], [51, -1.45], [68, -1.5], [103, -1.5], [115.5, -1.45], [148, -1.5]]) {
    crate(put, x, groundY(x), z, range(0.6, 0.9), range(0.3, 0.42));
    if (rnd() < 0.6) crate(put, x + jit(0.12), groundY(x) + 0.36, z, 0.55, 0.28);
  }
  for (const [x, lying] of [[29.2, 0], [65.2, 1], [88, 0], [110, 1], [139.5, 0]])
    put('drum', x, groundY(x) + (lying ? 0.27 : 0.42), -1.45, 0.56, 0.86, 0.56, lying ? Math.PI / 2 : jit(0.05), 0, lying ? 1.2 : jit(0.06));
  // Merdivenler
  for (const x of [10.6, 56.5, 100.5, 151]) {
    const g = groundY(x), lean = -0.3;
    for (const dx of [-0.2, 0.2]) put('plank', x + dx, g + 0.95, -1.68, 0.06, 2.05, 0.06, lean, 0, 0.03);
    for (let i = 0; i < 6; i++) { const y = 0.25 + i * 0.3; put('plank', x, g + y, -1.68 + (y - 0.95) * lean + 0.02, 0.44, 0.045, 0.045, 0, 0, jit(0.05)); }
  }
}

/** Dikenli tel: gevşek helezon + dikenler. */
function wireCoil(wire, x0, x1, z, radius) {
  let prev = null;
  for (let a = 0; ; a += TAU / 11) {
    const x = x0 + a * 0.052 + 0.07 * Math.sin(a * 0.37);
    if (x > x1) return;
    const r = radius * (0.86 + 0.16 * Math.sin(a * 0.23)), base = landY(x, z);
    const p = [x + Math.cos(a) * 0.18, base + radius * 0.8 + Math.sin(a) * r, z + Math.cos(a) * r];
    if (prev) wire.push(...prev, ...p);
    if (rnd() < 0.3) wire.push(p[0] - 0.035, p[1] - 0.03, p[2], p[0] + 0.035, p[1] + 0.03, p[2]);
    prev = p;
  }
}

function sagging(wire, a, b, sag) {
  for (let i = 0; i < 14; i++) for (const k of [i / 14, (i + 1) / 14])
    wire.push(lerp(a[0], b[0], k), lerp(a[1], b[1], k) - sag * 4 * k * (1 - k), lerp(a[2], b[2], k));
}

function buildNoMansLand(put, wire) {
  for (const [a, b, z, r] of [[-20, -4, -4.4, 0.42], [2, 17, -4.2, 0.4], [23, 31, -4.6, 0.45], [40, 58, -4.3, 0.38], [62, 76, -4.9, 0.46],
    [88, 104, -4.2, 0.42], [108, 121, -4.6, 0.4], [131, 152, -4.3, 0.44], [30, 70, -9.5, 0.5], [90, 135, -10.5, 0.5]]) {
    wireCoil(wire, a, b, z, r);
    let last = null;
    for (let x = a; x < b; x += range(2.2, 3.6)) {
      const y = landY(x, z), top = range(0.85, 1.25), tilt = jit(0.2);
      put('log', x, y + top / 2 - 0.1, z, 0.07, top + 0.2, 0.07, jit(0.15), 0, tilt);
      const p = [x - Math.sin(tilt) * top, y + top - 0.12, z];
      if (last) sagging(wire, last, p, range(0.05, 0.25));
      last = p;
    }
  }
  // Çapraz engeller
  for (const [x, z] of [[8, -6.5], [36, -7], [47, -5], [83, -7.5], [106, -6.6], [127, -8], [140, -5.4]]) for (const [rx, rz] of [[0.75, 0.3], [-0.75, 0.3], [0.1, 1.35]])
    put('log', x, landY(x, z) + 0.55, z, 0.11, 1.9, 0.11, rx, 0, rz, 0.5);

  // Ağaçlar kümeler hâlinde, araları boş
  for (const [cx, cz, n] of [[-8, -12, 3], [7, -18, 4], [16, -8.5, 1], [25, -24, 6], [41, -11, 2], [58, -20, 5], [67, -9, 1], [79, -27, 7], [95, -14, 3],
    [104, -8.5, 1], [116, -22, 6], [132, -12, 2], [143, -26, 6], [152, -10, 2], [168, -18, 5], [184, -13, 3]]) {
    for (let i = 0; i < n; i++) {
      const x = cx + jit(n * 1.5), z = cz + jit(n * 0.9), s = range(4.5, 8.5) * (rnd() < 0.2 ? 0.55 : 1);
      put(['treeA', 'treeB', 'treeC'][Math.floor(rnd() * 3)], x, landY(x, z), z, s * range(0.85, 1.2), s, s, 0, rnd() * TAU, jit(0.12), 1);
    }
  }
  // Telgraf direkleri, bir kısmı devrik
  let last = null;
  for (const [x, tilt] of [[-18, 0.05], [-1, -0.08], [17, 0.04], [35, 0.3], [54, -0.05], [72, 0.07], [90, -0.42], [108, 0.04], [126, -0.06], [144, 0.12], [163, -0.04], [181, 0.05]]) {
    const z = -16, y = landY(x, z), h = 7;
    put('log', x - Math.sin(tilt) * h / 2, y + Math.cos(tilt) * h / 2, z, 0.2, h, 0.2, 0, 0, tilt, 0.35);
    const tx = x - Math.sin(tilt) * h * 0.92, ty = y + Math.cos(tilt) * h * 0.92;
    put('plank', tx, ty, z, 1.7, 0.12, 0.12, 0, 0.25, tilt, 0.35);
    for (const dx of [-0.7, 0.7]) {
      const p = [tx + dx, ty + 0.08, z + dx * 0.2];
      if (last && Math.abs(tilt) < 0.2 && rnd() < 0.8) sagging(wire, [last[0] + dx, last[1], z], p, range(0.7, 1.6));
    }
    last = Math.abs(tilt) < 0.2 ? [tx, ty + 0.08] : null;
  }
  for (const [cx, cz, r] of CRATERS) for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, d = r * range(0.8, 1.7), x = cx + Math.cos(a) * d, z = Math.min(-3.2, cz + Math.sin(a) * d), s = range(0.15, 0.55);
    put('clod', x, landY(x, z) + s * 0.15, z, s, s * 0.7, s, rnd(), rnd() * 3);
  }
}

/** Kameraya yakın koyu silüetler. Alçak kütleler şeridin altında kalır, dikeyler incedir ve seyrektir. */
function buildForeground(put, wire) {
  for (const [x, z, h, tilt] of [[-6, 4.6, 1.9, 0.12], [10.2, 5, 2.3, -0.16], [18.5, 4.4, 1.5, 0.3], [35.2, 5.3, 1.1, -0.1], [44.8, 4.8, 2.5, 0.09], [61.5, 5, 1.8, -0.22],
    [73, 4.6, 2.2, 0.14], [91.6, 5.2, 2.6, -0.07], [102, 4.5, 1.6, 0.26], [117.5, 5, 2.3, -0.13], [134, 4.7, 2, 0.18], [146.3, 5.1, 2.5, -0.09], [157, 4.6, 1.7, 0.2]]) {
    const y = landY(x, z);
    put('log', x, y + h / 2 - 0.2, z, 0.085, h + 0.4, 0.085, jit(0.1), rnd() * 3, tilt, 0.12);
    const top = [x - Math.sin(tilt) * h * 0.85, y + h * 0.85, z], end = x + (rnd() < 0.5 ? -1 : 1) * range(1.8, 3);
    sagging(wire, top, [end, landY(end, z) + 0.15, z + 0.3], 0.18);
    if (rnd() < 0.6) wireCoil(wire, x - range(1, 2.5), x + range(1, 2.5), z, 0.27);
  }
  for (const [x, z, n] of [[1, 5.2, 4], [15.5, 4.8, 3], [27, 5.6, 5], [41, 5, 3], [55, 5.4, 5], [68, 4.9, 4], [80.5, 5.5, 5], [97, 5.2, 4], [112, 5, 5], [125, 5.6, 4], [141, 5.2, 5], [153, 5, 3]]) {
    for (let r = 0; r < 2; r++) bagRow((kind, ...a) => { a[9] = 0.16; put(kind, ...a); }, x + r * 0.35, x + (n - r) * 0.55, landY(x, z) + 0.08 + r * 0.18, z, 0.15);
  }
  for (const [x, z] of [[6.5, 4.4], [22, 5], [49.5, 5.3], [64.5, 4.6], [87.5, 5], [106.5, 5.4], [130, 4.8]]) for (let i = 0; i < 4; i++)
    put('plank', x + jit(0.7), landY(x, z) + range(0.05, 0.3), z + jit(0.5), range(0.7, 1.7), 0.16, 0.04, jit(0.4), jit(1), jit(0.4), 0.16);
}

function buildRuins(scene, material) {
  const parts = [];
  // x, z, genişlik, yükseklik, kat
  for (const [x, z, w, h, floors, ry] of [[-14, -46, 11, 9, 3, 0.15], [6, -58, 16, 13, 4, -0.1], [21, -38, 8, 6, 2, 0.2], [39, -66, 20, 17, 5, 0.08], [57, -44, 9, 10, 3, -0.2],
    [70, -34, 7, 5, 1, 0.3], [84, -60, 15, 12, 4, 0], [103, -42, 11, 8, 2, 0.15], [114, -68, 9, 21, 6, 0.05], [128, -36, 8, 7, 2, -0.25], [147, -56, 18, 14, 4, 0.1], [166, -44, 10, 9, 3, -0.1], [184, -60, 17, 13, 4, 0.1]]) {
    parts.push(ruinGeometry(w, h, w * 0.5, floors).rotateY(ry).translate(x, landY(x, z), z));
  }
  // Fabrika bacaları: biri sağlam, biri yarım
  for (const [x, z, h, r] of [[30, -72, 26, 1.5], [96, -76, 15, 1.7], [155, -78, 29, 1.6]])
    parts.push(new THREE.CylinderGeometry(r * 0.68, r, h, 12, 1).toNonIndexed().translate(x, h / 2, z));
  scene.add(new THREE.Mesh(mergeGeometries(parts), material));
}
