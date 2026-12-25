// Ternograd köprüsü: nehrin böldüğü, boşaltılmış yıkık kasaba merkezi. Sözleşme: docs/MIMARI.md "Serbest hareket sözleşmesi".
import * as THREE from 'three';
import { grimy, mudMaterial, noiseTexture } from './shaders.js';
import { ASH, BLACK, CONCRETE, EARTH, FIRES, FIRELIGHT, PI, RUST, SOOT, STEEL, Soup, TAU, TIMBER, WHITE, WORLD_NORMAL, addFlames, addSmoke, addSoot, asphaltTexture, bagGeometry, breach, burlapTexture, busWreck, carWreck, clothMaterial, createFrame, door, extend, hardMaterial, jit, mixed, mound, pick, pose, range, reseed, rnd, rockGeometry, rubble, shade, slab, tankWreck, tree, tuftGeometry, wall, win, woodTexture } from './ruins.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
const X0 = -70, X1 = 70, Z0 = -60, Z1 = 60, CELL = 0.625, NX = 224, NZ = 192, TX = 35, TZ = 40; // karo: 56 x 64 hücre
const WATER = -2.2, BANK = 5.6;

/** Catmull-Rom ile yumuşatılmış, sık örneklenmiş çizgi: [x, z, başlangıçtan uzaklık]. */
function curve(points, n = 8) {
  const out = [];
  points.forEach((b, i) => {
    const c = points[i + 1]; if (!c) return;
    const a = points[i - 1] ?? b, d = points[i + 2] ?? c;
    for (let k = 0; k < n; k++) { const t = k / n, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push([f(0), f(1), 0]); }
  });
  out.push([...points.at(-1), 0]);
  for (let i = 1; i < out.length; i++) out[i][2] = out[i - 1][2] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
  return out;
}
const hit = { d: 0, s: 0 }; // near() sonucu: uzaklık ve çizgi boyu
function near(line, x, z) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az, as] = line[i - 1], [bx, bz, bs] = line[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2;
    if (d < best) { best = d; hit.s = as + (bs - as) * t; }
  }
  return hit.d = Math.sqrt(best);
}

const RIVER = curve([[-95, -190], [-66, -128], [-50, -92], [-36, -66], [-28, -45], [-20, -24], [-4, -5], [7, 10], [13, 26], [24, 38], [40, 50], [50, 68], [58, 95], [84, 130], [110, 190]], 6);
const riverHalf = (s) => 6.3 + 0.8 * Math.sin(s * 0.075) + 0.5 * Math.sin(s * 0.19 + 2);
// Yol: orta çizgi, yarı genişlik
const ROADS = [
  [[[-190, 44], [-110, 32], [-72, 24], [-52, 21.5], [-36, 18], [-24, 10.8], [-15.4, 4.1], [-4, -5], [7.4, -14.1], [14, -19.3], [26, -24], [40, -19.5], [54, -22], [72, -32], [110, -44], [190, -50]], 3.6],
  [[[-40, 19], [-35, 31], [-23, 41], [-8, 46.5], [6, 50], [15, 47], [24, 38], [32, 29], [40, 19], [42.5, 5], [38, -8], [36, -20]], 2.3],
  [[[-23, 41], [-29, 53], [-34, 75], [-42, 120], [-40, 190]], 2.5],
  [[[22, -23], [17, -36], [22, -50], [20, -75], [28, -120], [20, -190]], 2.9],
].map(([p, half]) => [curve(p, 5), half]);
const LANE = curve([[-47, 20], [-59, 8], [-62, -10], [-57, -24]], 5); // çamurlu patika

// Köprü ekseni: yerel +x doğuya, nehre dik. Tabliyede iki delik.
const BR = { x: -4, z: -5, rot: 0.672, half: 14.6, w: 4.05 }, BC = Math.cos(BR.rot), BS = Math.sin(BR.rot);
const HOLES = [[2.3, 7.2, 0.9, 4.05], [-7.6, -5.7, -2.5, -0.9]]; // u0, u1, v0, v1
const deckY = (u) => 0.85 + 0.13 * Math.cos(u / BR.half * PI / 2);
const onBridge = (x, z) => { const dx = x - BR.x, dz = z - BR.z; return [dx * BC - dz * BS, dx * BS + dz * BC]; };
const bridgeAt = (u, v) => [BR.x + u * BC + v * BS, BR.z - u * BS + v * BC];
const FORD = { x: 24, z: 38, rot: 0.844, w: 1.9 };

const TRENCH = curve([[-66, -25], [-62.5, -31], [-56, -34.5], [-59.5, -42], [-52, -46], [-53, -53], [-44.5, -54.5], [-41, -48]], 1), TRENCH_LONG = TRENCH.at(-1)[2], TRENCH_DEEP = 0.98;
const trenchDepth = (s) => TRENCH_DEEP * smoothstep(s, 0.5, 5.5) * smoothstep(TRENCH_LONG - s, 0.5, 5.5);

// Bina tabanları: zemin bunların altında düzleşir. x, z, dönüş, en, derinlik, kapalı mı
const SITE = {
  flats: [-43, -6, 0.24, 28, 11.4, 1], hall: [-12, 28.5, -0.36, 20, 12, 1], shop: [22, -7, -0.42, 12, 8.6, 1], home: [56, 19, 0.35, 11, 8.6, 1],
  block: [46, -43, -0.28, 25, 11, 0], corner: [57, -5.5, 0.16, 12, 10, 0], cabin: [-55, 38, 0.52, 9.4, 7.6, 0], shell: [-46, 50.5, -0.2, 9, 7, 0], ruin: [0, -43, 0.62, 9.6, 7.4, 0], garage: [59.5, 43, -0.5, 7.4, 5.6, 0], kiosk: [-27, 21.6, 0.62, 4.2, 2.6, 0],
};
const FLOOR = 0.24;
const inSite = ([sx, sz, rot, w, d], x, z) => { const c = Math.cos(rot), s = Math.sin(rot), dx = x - sx, dz = z - sz, u = Math.abs(dx * c - dz * s) - w / 2, v = Math.abs(dx * s + dz * c) - d / 2; return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v); };
const PITS = [[-27, -7, 1.9], [-49, 9.5, 1.5], [-8.5, 14.5, 2.2], [13, -29, 2.4], [30, -12.5, 1.6], [31, 5.5, 2.3], [53, 33, 2.1], [47, -29, 1.8], [-36, -36, 2.4], [-46, -31, 1.7], [-21, 33.5, 1.5], [-3, 53, 2.0], [-60, 26, 1.8], [8, -53, 2.2], [62, -36, 1.9], [49.5, 11, 1.4], [-32, 45.5, 1.6]];

const riverEdge = (x, z) => near(RIVER, x, z) - riverHalf(hit.s); // eksi: suyun içi
function roadEdge(x, z) { let best = Infinity; for (const [line, half] of ROADS) best = Math.min(best, near(line, x, z) - half); return best; }

/** Kurulumda ızgara düğümlerinde bir kez hesaplanır; oyun ızgaradan okur. */
function shapeGround(x, z, road) {
  const slow = 0.18 * Math.sin(x * 0.11 + 1) * Math.sin(z * 0.09) + 0.10 * Math.sin(x * 0.29 + z * 0.23);
  let h = slow + 0.07 * Math.sin(x * 1.05 + z * 0.7) * Math.sin(z * 1.2 - x * 0.45) * smoothstep(road, -0.5, 1.5) - 0.12 * Math.exp(-(((road - 1) / 0.8) ** 2));
  const far = Math.max(Math.abs(x) - 80, Math.abs(z) - 70, 0); h += Math.min(5, far * 0.045);
  h -= 0.13 * Math.exp(-(((near(LANE, x, z) - 0.9) / 0.28) ** 2)); // patikada teker oluğu

  const edge = riverEdge(x, z), bank = BANK + 0.9 * Math.sin(hit.s * 0.21), dry = smoothstep(edge, -0.6, bank), [u, v] = onBridge(x, z), au = Math.abs(u), av = Math.abs(v);
  h = lerp(WATER - 0.22, h, dry) - 1.1 * smoothstep(-edge, 0.4, 3.2);
  if (au < 34 && av < 10) h = lerp(h, Math.max(h, 0.83 * (1 - smoothstep(au, 15.5, 31))), (1 - smoothstep(av, 4.3, 8.6)) * smoothstep(au, 13.1, 13.7)); // köprü dolgusu
  const fx = x - FORD.x, fz = z - FORD.z, fc = Math.cos(FORD.rot), fs = Math.sin(FORD.rot), across = Math.abs(fx * fs + fz * fc + 0.5 * Math.sin((fx * fc - fz * fs) * 0.4));
  if (edge < 3 && across < 5) h = Math.max(h, lerp(WATER + 0.13 + 0.07 * Math.sin(x * 2.1 + z * 1.3), WATER - 1.3, smoothstep(across, 2.1, 4.4))); // sığlık

  const trench = near(TRENCH, x, z);
  if (trench < 5) { const deep = trenchDepth(hit.s); h = lerp(h, FLOOR - 0.2 - deep, (1 - smoothstep(trench, 1.2, 1.75)) * smoothstep(deep, 0, 0.12)) + 0.16 * (deep / TRENCH_DEEP) * Math.exp(-(((trench - 2.5) / 0.7) ** 2)); }
  for (const [px, pz, r] of PITS) { const k = Math.hypot(x - px, z - pz) / r; if (k < 1.7) h += 0.12 * Math.exp(-((k - 1.05) ** 2) * 14) - 0.24 * r * smoothstep(1 - k, 0, 0.85); }
  for (const key in SITE) { const d = inSite(SITE[key], x, z); if (d < 3.2) h = lerp(FLOOR - 0.02, h, smoothstep(d, 0.7, 3.2)); }
  return h;
}

export function createBridge(scene) {
  reseed(41);
  const group = new THREE.Group();
  group.name = 'bridge';
  scene.add(group);
  const solids = [], covers = [], props = [], corpseSpots = [], loot = [], wire = [], fires = [], flames = [], smoke = [], soots = [], roofs = [];
  const uTime = { value: 0 };

  // --- zemin ızgarası ---
  const W = NX + 1, H = new Float32Array(W * (NZ + 1)), paint = new Float32Array(H.length * 3); // paint: moloz, yola uzaklık, kıyı
  for (let j = 0, i = 0; j <= NZ; j++) for (let k = 0; k <= NX; k++, i++) {
    const x = X0 + k * CELL, z = Z0 + j * CELL, road = roadEdge(x, z);
    H[i] = shapeGround(x, z, road);
    let dirt = 0; for (const [px, pz, r] of PITS) dirt = Math.max(dirt, 1 - smoothstep(Math.hypot(x - px, z - pz) / r, 0.7, 1.7));
    for (const key in SITE) dirt = Math.max(dirt, 0.75 * (1 - smoothstep(inSite(SITE[key], x, z), 0, 4)));
    paint[i * 3] = dirt; paint[i * 3 + 1] = clamp((road + 4) / 8, 0, 1); paint[i * 3 + 2] = smoothstep(-0.55 - H[i], 0, 1.1);
  }
  const base = H.slice();
  function terrain(x, z) {
    const fx = clamp((x - X0) / CELL, 0, NX - 0.001), fz = clamp((z - Z0) / CELL, 0, NZ - 0.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * W + i;
    return u > v ? H[k] + (H[k + 1] - H[k]) * u + (H[k + W + 1] - H[k + 1]) * v : H[k] + (H[k + W + 1] - H[k + W]) * u + (H[k + W] - H[k]) * v; // çizilen üçgenlerle aynı
  }
  function groundY(x, z) {
    const dx = x - BR.x, dz = z - BR.z, u = dx * BC - dz * BS, v = dx * BS + dz * BC;
    return u > -BR.half && u < BR.half && v > -BR.w && v < BR.w ? deckY(u) : terrain(x, z);
  }
  const stain = (x, z, r, k) => { // moloz tozu
    for (let j = Math.max(0, Math.ceil((z - r - Z0) / CELL)); j <= Math.min(NZ, (z + r - Z0) / CELL); j++) for (let i = Math.max(0, Math.ceil((x - r - X0) / CELL)); i <= Math.min(NX, (x + r - X0) / CELL); i++) { const at = (j * W + i) * 3; paint[at] = Math.max(paint[at], k * (1 - Math.hypot(X0 + i * CELL - x, Z0 + j * CELL - z) / r)); }
  };

  // --- bölgesel ağlar ---
  const chunks = new Map(), chunkKey = (x, z, w) => clamp(Math.floor((x - X0) / w), 0, 9) + 10 * clamp(Math.floor((z - Z0) / w), 0, 9);
  const soupAt = (x, z, low = false) => { const key = chunkKey(x, z, 24) + (low ? 100 : 0); if (!chunks.has(key)) chunks.set(key, new Soup()); return chunks.get(key); }; // low: gölgesiz, uzakta gizlenen ayrıntı
  const heap = (x, z, hw, hd, rot, h, o) => { mound(soupAt(x, z), soupAt(x, z, true), solids, groundY, x, z, hw, hd, rot, h, o); stain(x, z, Math.max(hw, hd) + 2.4, 0.95); };
  const scrap = (x, z, rx, rz, rot, count, big) => { rubble(soupAt(x, z, true), groundY, x, z, rx, rz, rot, count, big); stain(x, z, Math.max(rx, rz) + 1, 0.8); };
  /** Zeminin eğimine yatmış duruş. */
  const rest = (x, z, rot, half, lift = 0, roll = 0) => { const c = Math.cos(rot) * half, s = -Math.sin(rot) * half, a = groundY(x + c, z + s), b = groundY(x - c, z - s); return pose(x, (a + b) / 2 + lift, z, roll, rot, Math.atan2(a - b, half * 2)); };
  const wreck = (geo, x, z, rot, hw, hd, tall, { lift = 0, roll = 0, fire = 0, half = 1.4, y0 = 0.1 } = {}) => {
    soupAt(x, z).add(geo, rest(x, z, rot, half, lift, roll));
    const y = groundY(x, z); solids.push({ x, z, hw, hd, rot, y0: y - y0, y1: y + tall, material: 'metal' });
    if (fire) burn(x, y + 0.5, z, fire);
  };
  const burn = (x, y, z, power) => {
    if (fires.length < FIRES) fires.push(new THREE.Vector4(x, y, z, power));
    for (let i = 0; i < 3; i++) flames.push([x + jit(0.7), y - 0.35, z + jit(0.7), 0.85 * power, range(0.9, 1.5) * power, 0.85]);
    smoke.push([x, y + 0.4, z, 3, 13, 0.5]);
  };
  const instances = new Map(), size = new THREE.Vector3();
  const put = (kind, x, y, z, sx, sy, sz, rx, ry, rz, rgb) => { const key = `${kind}:${chunkKey(x, z, kind === 'bag' || kind === 'plank' || kind === 'log' ? 40 : 20)}`; if (!instances.has(key)) instances.set(key, []); instances.get(key).push([pose(x, y, z, rx, ry, rz).scale(size.set(sx, sy, sz)), rgb]); };
  const sag = (a, b, drop, n = 10) => { for (let i = 0; i < n; i++) for (const k of [i / n, (i + 1) / n]) { const x = lerp(a[0], b[0], k), z = lerp(a[2], b[2], k); wire.push(x, Math.max(groundY(x, z) + 0.03, lerp(a[1], b[1], k) - drop * 4 * k * (1 - k)), z); } };
  const cloth = new Soup(), drape = (matrix, w, h, tone, loose = 1) => { // üst kenarı asılı kumaş
    const geo = new THREE.PlaneGeometry(w, h, 5, 5).translate(0, -h / 2, 0), p = geo.attributes.position, color = [];
    for (let i = 0; i < p.count; i++) { const k = -p.getY(i) / h; p.setZ(i, 0.05 * Math.sin(p.getX(i) * 14)); color.push(...tone.slice(0, 3).map((v) => v * (0.75 + 0.25 * Math.cos(p.getX(i) * 14))), k * k * loose); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 4)); cloth.add(geo, matrix);
  };
  const kit = { solids, covers, props, wire, soots, fires, flames, smoke, roofs, groundY, terrain, soupAt, heap, scrap, rest, wreck, burn, put, sag, drape, stain, cover: (x, z, rot, w, h, material) => covers.push({ x, z, rot, w, h, material }) };

  buildBridge(kit);
  buildRiver(group, kit, uTime);
  buildTrench(kit);
  buildTown(kit);
  buildStreets(kit);
  const swing = buildTraces(kit);
  buildBorder(kit);
  buildScatter(kit);
  buildHorizon(group, kit, uTime);

  while (fires.length < FIRES) fires.push(new THREE.Vector4(0, -99, 0, 0));
  const uFires = { value: fires }, hard = kit.hard = hardMaterial(uTime, uFires), hidden = []; // hidden: [ağ, x, z, görünme uzaklığı]
  for (const [key, soup] of chunks) {
    const mesh = new THREE.Mesh(soup.geometry(), hard), low = key >= 100;
    mesh.castShadow = !low; mesh.receiveShadow = true;
    group.add(mesh);
    if (low) hide(mesh, 28);
  }
  kit.horizon.forEach((soup) => group.add(new THREE.Mesh(soup.geometry(), hard)));
  function hide(mesh, reach) { mesh.geometry.computeBoundingSphere(); const s = mesh.boundingSphere ?? mesh.geometry.boundingSphere; hidden.push([mesh, s.center.x, s.center.z, s.radius + reach]); }

  const wood = grimy(new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x86765f, roughness: 0.82 }), uTime), burlap = grimy(new THREE.MeshStandardMaterial({ map: burlapTexture(), color: 0x9a8f70, roughness: 0.9, vertexColors: true }), uTime);
  wood.bumpMap = wood.map; wood.bumpScale = 3; burlap.bumpMap = burlap.map; burlap.bumpScale = 3;
  const grass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide }), stone = grimy(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }), uTime);
  const KINDS = {
    plank: [new THREE.BoxGeometry(1, 1, 1), wood], log: [new THREE.CylinderGeometry(0.5, 0.55, 1, 6), wood], bag: [bagGeometry(), burlap],
    pebble: [rockGeometry(), stone], tuft: [tuftGeometry(), grass], reed: [tuftGeometry(11, 0.3), grass],
  }, tint = new THREE.Color();
  for (const [key, own] of instances) {
    const [geo, mat] = KINDS[key.split(':')[0]], mesh = new THREE.InstancedMesh(geo, mat, own.length);
    own.forEach(([matrix, rgb], i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, typeof rgb === 'number' ? tint.setScalar(rgb) : tint.setRGB(...rgb)); });
    mesh.computeBoundingSphere(); mesh.receiveShadow = true;
    group.add(mesh); hide(mesh, mat === wood || mat === burlap ? 30 : 15);
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  group.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x0a0b0b })));
  const clothMesh = new THREE.Mesh(cloth.geometry(), clothMaterial(uTime));
  clothMesh.frustumCulled = false; group.add(clothMesh);
  addSoot(group, soots); addSmoke(group, smoke, uTime); addFlames(group, flames, uTime);
  const seat = new THREE.Mesh(new Soup().box(0.5, 0.04, 0.2, TIMBER, 0, -1.55, 0).rod(0.012, 1.55, STEEL, 4, -0.23, -0.78, 0).rod(0.012, 1.55, STEEL, 4, 0.23, -0.78, 0).geometry(), hard);
  seat.rotation.order = 'YXZ'; seat.position.set(...swing); seat.rotation.y = swing[3]; group.add(seat); hide(seat, 40);

  // --- zemin karoları ---
  const ground = groundMaterial(uTime, uFires), tiles = [], n = new THREE.Vector3();
  const slopeAt = (i, j) => n.set(H[j * W + Math.max(0, i - 1)] - H[j * W + Math.min(NX, i + 1)], 2 * CELL, H[Math.max(0, j - 1) * W + i] - H[Math.min(NZ, j + 1) * W + i]).normalize();
  const TI = TX / CELL, TJ = TZ / CELL;
  const [fine, rough] = [1, 2].map((n) => { const index = []; for (let j = 0; j < TJ; j += n) for (let i = 0; i < TI; i += n) { const a = j * (TI + 1) + i, b = a + n * (TI + 1); index.push(a, b + n, a + n, a, b, b + n); } return new THREE.BufferAttribute(new Uint16Array(index), 1); }); // uzak karo dörtte bir üçgen
  for (let tj = 0; tj < 3; tj++) for (let ti = 0; ti < 4; ti++) {
    const count = (TI + 1) * (TJ + 1), geo = new THREE.BufferGeometry(), color = new Float32Array(count * 3);
    for (let j = 0, k = 0; j <= TJ; j++) for (let i = 0; i <= TI; i++, k++) { const at = ((tj * TJ + j) * W + ti * TI + i) * 3; color.set(paint.subarray(at, at + 3), k * 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(color, 3)); geo.setIndex(fine);
    const mesh = new THREE.Mesh(geo, ground); mesh.receiveShadow = true; group.add(mesh);
    const tile = { geo, i: ti * TI, j: tj * TJ, x: X0 + (ti + 0.5) * TX, z: Z0 + (tj + 0.5) * TZ, dirty: false }; tiles.push(tile); refresh(tile);
  }
  function refresh({ geo, i: i0, j: j0 }) {
    const { position, normal } = geo.attributes;
    for (let j = 0, k = 0; j <= TJ; j++) for (let i = 0; i <= TI; i++, k++) { slopeAt(i0 + i, j0 + j); position.setXYZ(k, X0 + (i0 + i) * CELL, H[(j0 + j) * W + i0 + i], Z0 + (j0 + j) * CELL); normal.setXYZ(k, n.x, n.y, n.z); }
    position.needsUpdate = normal.needsUpdate = true; geo.computeBoundingSphere();
  }
  buildOutland(group, ground);

  const indoor = (x, z) => roofs.some((r) => inSite(r, x, z) < 0);
  const trail = (x, z) => { const [u, v] = onBridge(x, z); return Math.abs(u) < BR.half + 1 && Math.abs(v) < BR.w + 0.5; };
  return {
    id: 'bridge', name: 'Ternograd köprüsü', bounds: { x0: X0, x1: X1, z0: Z0, z1: Z1 }, start: { x: -33, z: 13.6, yaw: 1.0 },
    groundY, solids, covers, props, indoor,
    chart: { // asker haritasının çizdiği yerler
      river: { line: RIVER, half: 6.3 }, roads: ROADS, lane: LANE, trench: TRENCH,
      bridge: { x: BR.x, z: BR.z, rot: BR.rot, w: BR.half * 2, d: BR.w * 2 }, ford: { x: FORD.x, z: FORD.z, rot: FORD.rot, w: 17, d: FORD.w * 2 },
      sites: Object.values(SITE).map(([x, z, rot, w, d, open]) => ({ x, z, rot, w, d, open: !!open })),
    },
    corpseSpots: [[-17.6, 3.2, 0.7], [-9.2, 0.5, 2.2], [9.8, -17.4, 4.0], [-57.4, 19.6, 1.2], [-57.6, -38.2, 5.1], [-6.2, 40.2, 2.9], [27.6, 33.4, 0.4], [44.8, 1.6, 3.6], [19.6, -40.6, 5.6], [55, 12.4, 1.9], [-45.4, -9.0, 4.4]].map(([x, z, rot]) => ({ x, z, rot })),
    loot: [[-54.9, -1], [-42.6, -3.6], [-17.8, 28.4], [-9.6, 28.3], [24.4, -9.6], [19.4, -5.2], [60.5, 18.8], [51.4, 18], [-56.6, -36.2], [-55.7, -44], [1.4, -44], [-44.8, 51], [3.4, -9.3], [52.4, 45.6]].map(([x, z]) => ({ x, z })),
    posts: {
      ally: [[-62, 20], [-63, 4], [-60, -19], [-49, 30], [-37, 54], [-26, 47], [-10, 53], [-50, 14], [-30, 27], [-28, -20], [-56, -40]].map(([x, z]) => ({ x, z })),
      enemy: [[62, -20], [64, 8], [61, 30], [48, 40], [30, -50], [8, -36], [-8, -53], [44, -14], [33, 14], [62, -52], [28, -34]].map(([x, z]) => ({ x, z })),
    },
    crater(x, z, r) {
      if (trail(x, z) || riverEdge(x, z) < 0 || [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => indoor(x + dx, z + dz))) return; // döşeme ve tabliye çukurlaşmaz
      const reach = r * 1.4, i0 = Math.max(0, Math.ceil((x - reach - X0) / CELL)), i1 = Math.min(NX, Math.floor((x + reach - X0) / CELL)), j0 = Math.max(0, Math.ceil((z - reach - Z0) / CELL)), j1 = Math.min(NZ, Math.floor((z + reach - Z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(X0 + i * CELL - x, Z0 + j * CELL - z) / r, at = j * W + i;
        H[at] = Math.max(base[at] - 0.8, H[at] - 0.26 * r * (1 - smoothstep(d, 0, 1)) + 0.08 * r * (1 - smoothstep(Math.abs(d - 1), 0, 0.37))); // aynı yere düşenler kuyu açmaz
      }
      for (const t of tiles) if (i1 >= t.i - 1 && i0 <= t.i + TI + 1 && j1 >= t.j - 1 && j0 <= t.j + TJ + 1) { t.dirty = true; refresh(t); }
    },
    clearCraters() { H.set(base); for (const t of tiles) if (t.dirty) { t.dirty = false; refresh(t); } },
    update(dt, t, x = 0, z = 0) {
      uTime.value = t % 3600;
      kit.ripple.offset.set(t * 0.011 % 1, t * 0.019 % 1);
      seat.rotation.x = 0.16 * Math.sin(t * 1.9) * (0.6 + 0.4 * Math.sin(t * 0.23));
      for (const tile of tiles) { const want = Math.max(Math.abs(tile.x - x) - TX / 2, Math.abs(tile.z - z) - TZ / 2) < 14 ? fine : rough; if (tile.geo.index !== want) tile.geo.setIndex(want); }
      for (const [mesh, cx, cz, reach] of hidden) mesh.visible = (cx - x) ** 2 + (cz - z) ** 2 < reach * reach;
    },
    setVisible(on) { group.visible = on; },
  };
}

// Kent dalı. street: [sokağa dik uzaklık, sokak boyu, kaplama (0 toprak, .5 avlu, 1 plaka), kavşağa uzaklık (eksi: yaya geçidi yok)].
const STREET = {
  road: /* glsl */`
      float city = smoothstep(0.08, 0.40, vStreet.z), near40 = 1.0 - smoothstep(28.0, 44.0, mudDepth);
      road = mix(road, smoothstep(0.05, -0.05, edge + (fine.r - 0.5) * 0.12) * (1.0 - smoothstep(0.46, 0.56, dust * 0.9 + (nB.a - 0.5) * 0.7)), city);
      // Oluk: bordür dibinde biriken su ve tortu
      float gutter = smoothstep(-0.95, -0.45, edge + (nB.r - 0.5) * 0.7) * smoothstep(0.04, -0.06, edge) * city;
      puddle = max(puddle * mix(1.0, smoothstep(0.62, 0.70, mudA.a * 0.6 + (1.0 - mudB.r) * 0.4 + 0.07 * road), city), gutter * smoothstep(0.50, 0.58, nA.a * 0.55 + nB.a * 0.45 + 0.10 * uWet.x) * near40);`,
  silt: /* glsl */`
      silt *= 1.0 - 0.62 * city;
      silt = max(silt, gutter * 0.55 * (1.0 - puddle));
      // Şerit ve yaya geçidi: asfaltla birlikte aşınır
      vec2 lane = vStreet.xy, laneW = fwidth(lane) + 0.0001;
      float whole = step(length(laneW), 3.0 * length(fwidth(rp)) + 0.002), mouth = abs(vStreet.w); // iki sokağın birleştiği gözde koordinat kopar
      float dash = smoothstep(0.075 + laneW.x, 0.075, abs(lane.x)) * step(fract(lane.y / 6.4), 0.46) * smoothstep(4.5, 4.8, mouth);
      float zebra = smoothstep(1.2, 1.3, vStreet.w) * smoothstep(4.1, 4.0, vStreet.w) * smoothstep(0.24 - laneW.x, 0.24 + laneW.x, abs(fract(lane.x / 1.05) - 0.5)) * step(edge, -0.35);
      float wear = smoothstep(0.43, 0.66, nB.r * 0.45 + nA.r * 0.25 + fine.r * 0.35) * (1.0 - crack) * (1.0 - puddle) * whole * city;
      tar = mix(tar, vec3(0.235, 0.230, 0.212) * (0.55 + 0.6 * fine.r), wear * max(dash, zebra) * 0.6);
      // Rögar kapağı
      vec2 hole = vec2(lane.x - 1.25, mod(lane.y + 9.0, 31.0) - 15.5);
      float lid = length(hole), iron = smoothstep(0.37, 0.35, lid) * whole * city * step(0.6, mouth);
      tar = mix(tar, vec3(0.030, 0.026, 0.022) * (0.6 + 0.8 * step(0.5, fract(hole.x * 9.0)) * step(0.5, fract(hole.y * 9.0))), iron);
      tar *= 1.0 - 0.6 * smoothstep(0.05, 0.0, abs(lid - 0.38)) * whole * city * step(0.6, mouth);
      silt *= 1.0 - iron;`,
  soil: /* glsl */`
      // Avlu: ezilmiş toprak, cüruf ve moloz tozu. Orman rengi yok.
      float clay = smoothstep(0.42, 0.62, nA.a * 0.6 + nB.r * 0.4);
      vec3 yard = mix(vec3(0.074, 0.070, 0.062), vec3(0.044, 0.038, 0.030), clay) * (0.35 + 1.25 * fine.r) * mix(0.75, 1.2, nA.r);
      soil = mix(soil, mix(yard, vec3(0.012, 0.012, 0.011), puddle * 0.85), city * 0.94);
      // Plakalar: kaldırımda sokağı izleyen küçük taş, meydanda ve rıhtımda büyük beton
      float curb = step(edge, 3.3);
      vec2 tile = mix(rp / 2.2, lane / 0.75, curb), tileW = fwidth(tile), spot = fract(tile), gapTo = min(spot, 1.0 - spot);
      float seen = 1.0 - smoothstep(0.12, 0.42, max(tileW.x, tileW.y)), size = mix(0.005, 0.014, curb);
      float joint = (1.0 - min(smoothstep(size, size * 2.0 + tileW.x, gapTo.x), smoothstep(size, size * 2.0 + tileW.y, gapTo.y))) * seen;
      vec3 own = fract(sin(vec3(dot(floor(tile), vec2(127.1, 311.7)), dot(floor(tile), vec2(269.5, 183.3)), dot(floor(tile), vec2(419.2, 371.9)))) * 43758.5453);
      own = mix(vec3(0.5), own, seen * mix(1.0, step(length(tileW), 5.0 * length(fwidth(rp)) + 0.01), curb));
      float slab = smoothstep(0.60, 0.70, vStreet.z + (nB.r - 0.5) * 0.35) * (1.0 - road) * city;
      slab *= 1.0 - step(own.x, 0.03 + 0.42 * smoothstep(0.50, 0.66, nA.a + dust * 0.3)); // sökülmüş taş
      vec3 stone = mix(vec3(0.098, 0.096, 0.089), vec3(0.082, 0.077, 0.068), own.y) * (0.72 + 0.5 * fine.r) * (0.82 + 0.36 * own.z) * mix(0.72, 1.18, nA.r);
      stone *= (1.0 - 0.5 * joint) * (1.0 - 0.72 * wideTex.g * (1.0 - curb)) * (1.0 - 0.45 * fine.g * step(0.62, own.y)) * (1.0 - 0.45 * clay);
      stone = mix(stone, vec3(0.011, 0.012, 0.012), puddle * 0.85);
      soil = mix(soil, stone, slab);
      soil = mix(soil, vec3(0.125, 0.122, 0.112) * (0.5 + 0.7 * nB.r), smoothstep(0.30, 0.24, edge) * (1.0 - road) * city * 0.8 * (1.0 - puddle)); // uzaktan bordür
      paved = max(paved, slab * 0.999);
      vec3 ground = mix(soil, tar, road * (1.0 - silt));`,
};

/** Çamurun üstünde kırık asfalt, moloz tozu ve ıslak kıyı. town: sonsuz dünyanın sokak kaplaması; `street` özniteliğini okur. */
export function groundMaterial(uTime, uFires, town = false) {
  const material = mudMaterial(uTime), base = material.onBeforeCompile;
  material.vertexColors = true;
  if (town) material.onBeforeCompile = (shader) => {
    base(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 street;\nvarying vec4 vStreet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStreet = street;');
  };
  return extend(material, { uAsphalt: { value: asphaltTexture() }, uFires }, `${town ? 'varying vec4 vStreet;\n' : ''}uniform sampler2D uAsphalt;\n${FIRELIGHT}`, {
    roughnessmap_fragment: /* glsl */`
      vec2 rp = vFogWorld.xz;
      vec4 nA = texture2D(uNoise, rp * 0.071 + 0.2), nB = texture2D(uNoise, rp.yx * 0.43);
      vec3 fine = texture2D(uAsphalt, rp * 0.37).rgb, wideTex = texture2D(uAsphalt, rp.yx * 0.105 + 0.31).rgb;
      float edge = vColor.g * 8.0 - 4.0, dust = vColor.r, shore = vColor.b;
      float road = smoothstep(0.10, -0.10, edge + 0.22 + (nB.r - 0.5) * 1.5 + (nA.a - 0.5) * 1.5 + (fine.r - 0.5) * 0.25);
      road *= 1.0 - smoothstep(0.42, 0.52, dust * 0.9 + (nB.a - 0.5) * 0.7);
      road *= 1.0 - smoothstep(0.2, 0.6, shore);${town ? STREET.road : ''}
      float tyre = smoothstep(0.24, 0.14, abs(abs(edge + 2.0 + 0.35 * sin(rp.x * 0.13 + rp.y * 0.17)) - 0.86)) * smoothstep(0.30, 0.48, nA.a + 0.10);
      float crack = max(fine.g * 0.75, wideTex.g);
      vec3 tar = vec3(0.064, 0.063, 0.060) * (0.35 + 1.35 * fine.r) * mix(0.62, 1.25, nA.r) * (1.0 - 0.5 * wideTex.b - 0.35 * fine.b);
      tar *= 1.0 - 0.85 * crack;
      tar = mix(tar, vec3(0.010, 0.011, 0.011), puddle * 0.85);
      float silt = smoothstep(0.50, 0.63, nA.r * 0.45 + nB.a * 0.55 + 0.16 * smoothstep(-1.6, 0.0, edge));
      silt = max(silt * 0.85, tyre * 0.6);${town ? STREET.silt : ''}
      float paved = road * (1.0 - silt);
      float gravel = max(smoothstep(1.7, 0.2, edge + (nB.a - 0.5) * 2.0), smoothstep(0.25, 0.8, dust + (nB.r - 0.5) * 0.8)) * (1.0 - puddle) * (1.0 - shore);
      vec3 soil = mix(diffuseColor.rgb, mix(vec3(0.085, 0.078, 0.066), vec3(0.115, 0.108, 0.096), dust) * (0.15 + 1.5 * fine.r * fine.r), gravel * 0.65);
      soil = mix(soil, vec3(0.060, 0.050, 0.028) * (0.4 + 1.1 * nB.r), smoothstep(0.50, 0.62, nA.a) * (1.0 - gravel) * (1.0 - road) * (1.0 - puddle) * 0.6); // ölü ot
      soil *= 1.0 - 0.5 * tyre * (1.0 - road);
      soil = mix(soil, vec3(0.020, 0.016, 0.011) * (0.5 + nB.r), shore * 0.8);
      ${town ? STREET.soil : ''}
      diffuseColor.rgb = ${town ? 'ground' : 'mix(soil, tar, paved)'};
      wetness = mix(max(wetness, max(tyre, shore) * uWet.x), uWet.x * (0.45 + 0.55 * nB.r), paved);`,
    clearcoat_normal_fragment_begin: /* glsl */`
      vec2 grit = (texture2D(uNoise, rp * 1.9).gb - 0.5) * 0.5 + (texture2D(uNoise, rp * 0.31).gb - 0.5) * 0.25;
      normal = normalize(mix(normal, normalize(nonPerturbedNormal - (viewMatrix * vec4(grit.x, 0.0, grit.y, 0.0)).xyz), paved * (1.0 - puddle)));`,
    emissivemap_fragment: `totalEmissiveRadiance += firelight(vFogWorld, ${WORLD_NORMAL}) * (diffuseColor.rgb + 0.003) * vec3(5.0, 1.75, 0.42);`,
  });
}

/** Oynanan alanın dışında ufka kadar süren kaba arazi. */
function buildOutland(group, material) {
  const axis = (a, b) => { const out = [a + 1, b - 1]; for (let v = a + 10; v < b - 5; v += 10) out.push(v); for (const d of [5, 11, 18, 27, 40, 60, 90, 130]) out.push(a - d, b + d); return out.sort((p, q) => p - q); };
  const xs = axis(X0, X1), zs = axis(Z0, Z1), position = [], color = [], index = [];
  zs.forEach((z, j) => xs.forEach((x, i) => {
    const road = roadEdge(x, z), inside = x > X0 && x < X1 && z > Z0 && z < Z1;
    position.push(x, shapeGround(x, z, road) - (inside ? 0.3 : 0), z); color.push(0.2, clamp((road + 4) / 8, 0, 1), 0);
    if (!i || !j) return;
    const b = j * xs.length + i, a = b - xs.length;
    if (xs[i - 1] > X0 && x < X1 && zs[j - 1] > Z0 && z < Z1) return;
    index.push(a - 1, b, a, a - 1, b - 1, b);
  }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); geo.setIndex(index); geo.computeVertexNormals();
  group.add(new THREE.Mesh(geo, material));
}

/** Tabliye, kirişler, ayaklar, korkuluk, iki delik ve üstündeki enkaz. */
function buildBridge({ solids, soupAt, wire, wreck, heap, put, cover, scrap }) {
  const F = createFrame(soupAt(BR.x, BR.z), solids, BR.x, 0, BR.z, BR.rot), half = BR.half, tar = [0.052, 0.051, 0.049, 0.12], lip = shade(CONCRETE, 0.8);
  // Tabliye boy boy: her parça kendi eğiminde; deliğe düşen yerler boş kalır
  const cutsU = [-half, -11, HOLES[1][0], HOLES[1][1], -2.6, HOLES[0][0], HOLES[0][1], 10.6, half];
  for (let i = 1; i < cutsU.length; i++) {
    const u0 = cutsU[i - 1], u1 = cutsU[i], u = (u0 + u1) / 2, y = (deckY(u0) + deckY(u1)) / 2, tilt = Math.atan2(deckY(u1) - deckY(u0), u1 - u0), hole = HOLES.find((h) => u > h[0] && u < h[1]);
    for (const [v0, v1] of hole ? [[-BR.w, hole[2]], [hole[3], BR.w]] : [[-BR.w, BR.w]]) {
      if (v1 - v0 < 0.2) continue;
      F.box(u1 - u0 + 0.02, 0.06, v1 - v0, tar, u, y - 0.03, (v0 + v1) / 2, 0, 0, tilt); F.box(u1 - u0, 0.34, v1 - v0, lip, u, y - 0.23, (v0 + v1) / 2, 0, 0, tilt);
    }
    for (const v of [-3.3, -1.1, 1.1, 3.3]) if (!hole || v < hole[2] || v > hole[3]) F.box(u1 - u0, 0.6, 0.34, shade(CONCRETE, 0.55), u, y - 0.68, v, 0, 0, tilt);
  }
  for (const u of [-5, 4.4]) { F.box(0.9, 0.55, 8.4, shade(CONCRETE, 0.7), u, -0.3, 0); for (const v of [-2.7, 0, 2.7]) F.add(new THREE.CylinderGeometry(0.42, 0.5, 3.4, 10), shade(CONCRETE, 0.7), u, -2.1, v); }
  for (const s of [-1, 1]) { F.box(4.4, 3.4, 8.7, shade(CONCRETE, 0.6), s * 11.7, -1.35, 0); }
  // Kaldırım ve korkuluk: kimi yerde yalnız bordür kalmış
  for (const v of [-3.72, 3.72]) for (let u = -half + 0.05; u < half - 0.3;) {
    const len = Math.min(range(1.7, 2.5), half - u), mid = u + len / 2, y = deckY(mid), lost = v > 0 && mid > 1.2 && mid < 8.2;
    const gone = lost || rnd() < 0.24, tall = gone ? 0.52 : 1.02;
    if (!lost) { F.box(len - 0.02, 0.16, 0.7, lip, mid, y + 0.06, v); F.box(len - 0.03, gone ? 0.5 : 0.22, 0.24, mixed(CONCRETE, ASH, rnd() * 0.4), mid, y + (gone ? 0.27 : 0.9), v + Math.sign(v) * 0.22, gone ? jit(0.06) : 0); }
    if (!gone) for (let k = 0; k < 6; k++) F.box(0.12, 0.72, 0.14, CONCRETE, u + (k + 0.5) * len / 6, y + 0.44, v + Math.sign(v) * 0.22);
    else if (!lost) for (let k = 0; k < 3; k++) { const [x, z] = bridgeAt(u + rnd() * len, v + Math.sign(v) * 0.22); wire.push(x, y + 0.4, z, x + jit(0.3), y + range(0.7, 1.05), z + jit(0.3)); }
    if (!lost) F.solid(mid, v + Math.sign(v) * 0.22, len / 2, 0.14, 0, -3, y + tall, 'concrete');
    u += len;
  }
  // Delikler: kenarı kalkmış beton ve kıvrık demir, içinden kara su görünür
  for (const [u0, u1, v0, v1] of HOLES) {
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2, y = deckY(u), ends = [[u0, v, 0, v1 - v0], [u1, v, 0, v1 - v0], [u, v0, 1, u1 - u0], [u, v1, 1, u1 - u0]];
    F.solid(u, v, (u1 - u0) / 2 - 0.05, (v1 - v0) / 2 - 0.05, 0, -4, y + 0.55, 'concrete');
    for (const [eu, ev, along, len] of ends) {
      if (Math.abs(ev) > 3.9) continue;
      for (let s = -len / 2 + 0.3; s < len / 2; s += range(0.45, 0.8)) {
        const pu = along ? eu + s : eu + Math.sign(u - eu) * 0.12, pv = along ? ev + Math.sign(v - ev) * 0.12 : ev + s;
        if (rnd() < 0.75) F.box(range(0.4, 0.7), range(0.2, 0.34), range(0.35, 0.6), mixed(CONCRETE, ASH, rnd() * 0.5), pu, y + 0.12, pv, jit(0.55), jit(0.7), jit(0.55));
        const [x, z] = bridgeAt(pu, pv), [tx, tz] = bridgeAt(along ? pu + jit(0.3) : lerp(pu, u, 0.3), along ? lerp(pv, v, 0.35) : pv + jit(0.3));
        for (let k = 0; k < 2; k++) wire.push(x, y - 0.15, z, (x + tx) / 2, y + range(0.3, 0.62), (z + tz) / 2, (x + tx) / 2, y + range(0.3, 0.6), (z + tz) / 2, tx + jit(0.2), y + range(0.1, 0.5), tz + jit(0.2));
      }
    }
  }
  F.box(5.2, 0.42, 3.2, shade(CONCRETE, 0.75), 4.9, -1.75, 3.5, 0.5, 0.12, -0.16); // düşen tabliye suda yatar
  F.box(2.0, 0.34, 1.5, shade(CONCRETE, 0.7), -6.4, -2.05, -1.9, 0.3, 0.4, 0.2);

  const [bx, bz] = bridgeAt(-1.1, 1.75); wreck(busWreck(0.8), bx, bz, BR.rot + 0.42, 4.5, 1.25, 2.55, { fire: 1.05, half: 2 }); // otobüs yolu yarı kapatır
  const [cx, cz] = bridgeAt(9.4, -2.2); wreck(carWreck(false), cx, cz, BR.rot - 0.5, 2.1, 0.86, 1.12);
  const [mx, mz] = bridgeAt(-10.6, 2.5); heap(mx, mz, 1.0, 0.8, BR.rot + 0.3, 1.05, { chunks: 9, big: 0.5 });
  for (const [u, v, r, w, h, m] of [[-12.2, -1.5, 1.5, 2.0, 1.2, 'sandbag'], [-3.6, -2.3, 1.35, 1.8, 1.15, 'concrete'], [5.2, -1.4, 1.75, 1.9, 1.15, 'sandbag'], [11.6, 1.6, 1.4, 2.1, 1.2, 'concrete']]) { const [x, z] = bridgeAt(u, v); cover(x, z, BR.rot + r, w, h, m); }
  for (const u of [-9, 0.5, 8]) { const [x, z] = bridgeAt(u, jit(2)); scrap(x, z, 2.2, 2.2, 0, 16, 0.35); }
  for (let i = 0; i < 9; i++) { const [x, z] = bridgeAt(-13.2 + jit(0.5), 1.6 + jit(1.4)); put('bag', x, deckY(-13) + 0.1, z, 0.58, 0.2, 0.36, jit(0.2), rnd() * 3, jit(0.2), range(0.6, 1)); }
}

/** Kara su, sazlık, sığlıktaki döküntü ve yürünmez nehir katıları. */
function buildRiver(group, kit, uTime) {
  const { solids, soupAt, put, terrain, cover, wreck } = kit, position = [], uv = [], index = [], first = RIVER.findIndex((p) => p[1] > -150);
  RIVER.forEach(([x, z, s], i) => {
    const a = RIVER[Math.max(0, i - 1)], b = RIVER[Math.min(RIVER.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, w = riverHalf(s) + 2.2;
    for (const k of [-1, 1]) { position.push(x + nx * w * k, WATER, z + nz * w * k); uv.push(k * w / 9, s / 9); }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index); geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) { geo.index.array.reverse(); geo.computeVertexNormals(); }
  kit.ripple = noiseTexture.clone(); kit.ripple.repeat.set(2, 2);
  const water = grimy(new THREE.MeshStandardMaterial({ color: 0x0b0e0c, roughness: 0.16, bumpMap: kit.ripple, bumpScale: 1.3 }), uTime);
  group.add(new THREE.Mesh(geo, water));

  // Katı: kıvrımı izleyen kısa kutular; köprü ve sığlığın altı boş
  const at = (s) => { let i = 1; while (i < RIVER.length - 1 && RIVER[i][2] < s) i++; const a = RIVER[i - 1], b = RIVER[i], k = clamp((s - a[2]) / (b[2] - a[2]), 0, 1); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; };
  near(RIVER, BR.x, BR.z); const sB = hit.s; near(RIVER, FORD.x, FORD.z); const sF = hit.s; near(RIVER, -40, -72); const s0 = hit.s; near(RIVER, 52, 72); const s1 = hit.s;
  for (const [a, b] of [[s0, sB - BR.w - 0.1], [sB + BR.w + 0.1, sF - FORD.w], [sF + FORD.w, s1]]) {
    const count = Math.ceil((b - a) / 5);
    for (let i = 0; i < count; i++) { const u = lerp(a, b, i / count), v = lerp(a, b, (i + 1) / count), [ax, az] = at(u), [bx, bz] = at(v); solids.push({ x: (ax + bx) / 2, z: (az + bz) / 2, hw: Math.hypot(bx - ax, bz - az) / 2 + 0.02, hd: riverHalf((u + v) / 2) - 0.1, rot: Math.atan2(-(bz - az), bx - ax), y0: WATER - 1.5, y1: WATER + 0.75, material: 'water' }); }
  }
  // Sığlık: yıkılmış yaya köprüsünün döşemeleri
  const F = createFrame(soupAt(FORD.x, FORD.z), solids, FORD.x, WATER, FORD.z, FORD.rot);
  for (const [u, v, ry, rx, rz, w] of [[-5.2, 2.9, 0.1, 0.35, 0.1, 3.4], [-1, 3.1, -0.2, -0.4, -0.08, 3.6], [3.7, 2.7, 0.15, 0.3, 0.05, 3.2], [-3, -3.2, 0.3, 0.45, -0.1, 3], [2.4, -3.0, -0.1, -0.3, 0.1, 3.4]]) { F.box(w, 0.24, 1.7, mixed(CONCRETE, EARTH, 0.35), u, 0.42, v, rx, ry, rz); F.solid(u, v, w / 2, 0.55, ry, -1, 0.85, 'concrete'); }
  for (const [u, v] of [[-6.4, -2.6], [6.2, 2.4], [6.6, -2.8]]) { F.add(new THREE.CylinderGeometry(0.34, 0.4, 3.4, 9), mixed(CONCRETE, EARTH, 0.4), u, 0.4, v, jit(0.12), 0, jit(0.12)); F.solid(u, v, 0.32, 0.32, 0, -1, 2.0, 'concrete', { thin: true }); }
  const fx = (u, v) => F.at(u, v), [ax, az] = fx(0.6, 0.4), [bx, bz] = fx(-8.6, 1.0), [cx, cz] = fx(8.8, -0.8);
  cover(ax, az, FORD.rot + 1.2, 1.6, 1.1, 'concrete'); cover(bx, bz, FORD.rot + 1.5, 2, 1.1, 'log'); cover(cx, cz, FORD.rot + 1.8, 1.9, 1.1, 'sandbag');
  const [wx, wz] = [19, 24]; wreck(carWreck(true), wx, wz, 2.2, 2.1, 0.86, 1.3, { lift: -0.15, roll: 0.25 }); // kıyıya kaymış minibüs
  for (let i = 0; i < 900; i++) { // saz ve ölü ot
    const p = RIVER[Math.floor(range(first, RIVER.length - 6))], x = p[0] + jit(15), z = p[1] + jit(15), e = riverEdge(x, z), [u, v] = onBridge(x, z), ford = Math.hypot(x - FORD.x, z - FORD.z) < 11 && Math.abs((x - FORD.x) * Math.sin(FORD.rot) + (z - FORD.z) * Math.cos(FORD.rot)) < 2.4;
    if (e < -0.9 || e > 2.6 || ford || Math.abs(v) < 4.6 && Math.abs(u) < 15 || Math.sin(x * 0.31 + z * 0.17) + Math.sin(z * 0.43) < -0.35 || Math.abs(x) > 69 || Math.abs(z) > 59) continue;
    const s = range(0.9, 1.75), k = range(0.6, 1.15); put('reed', x, terrain(x, z) - 0.05, z, s * 0.8, s, s * 0.8, jit(0.14), rnd() * TAU, jit(0.14), [0.095 * k, 0.078 * k, 0.045 * k]);
  }
}

/** Zikzak hendek: tahta kaplama, dikme, çuval, bir bölümde kütük çatı. */
function buildTrench({ solids, soupAt, put, terrain, cover, props, roofs, wire }) {
  // Duvar çizgisi: köşelerde gönyeli kaydırma
  const side = (offset) => TRENCH.map(([x, z], i) => {
    const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, p = i ? dir(TRENCH[i - 1], TRENCH[i]) : dir(TRENCH[0], TRENCH[1]), q = i < TRENCH.length - 1 ? dir(TRENCH[i], TRENCH[i + 1]) : p;
    let nx = -(p[1] + q[1]), nz = p[0] + q[0]; const l = Math.hypot(nx, nz), k = offset / ((nx * -p[1] + nz * p[0]) / l); return [x + nx / l * k, z + nz / l * k];
  });
  for (const k of [-1, 1]) {
    const line = side(k * 1.08);
    for (let i = 1; i < line.length; i++) {
      let [ax, az] = line[i - 1], [bx, bz] = line[i]; const l = Math.hypot(bx - ax, bz - az);
      if (i === 1) { ax = lerp(ax, bx, 2.6 / l); az = lerp(az, bz, 2.6 / l); } if (i === line.length - 1) { const m = 1 - 2.6 / l; bx = lerp(ax, bx, m); bz = lerp(az, bz, m); }
      const len = Math.hypot(bx - ax, bz - az), rot = Math.atan2(-(bz - az), bx - ax), nx = Math.sin(rot) * k, nz = Math.cos(rot) * k, on = (s, o) => [lerp(ax, bx, s / len) + nx * o, lerp(az, bz, s / len) + nz * o];
      const [mx, mz] = on(len / 2, 0.2), rim = terrain(...on(len / 2, 1.3)), floor = terrain(...on(len / 2, -1)), top = Math.max(rim + 0.42, floor + 0.95);
      solids.push({ x: mx, z: mz, hw: len / 2 + 0.1, hd: 0.22, rot, y0: floor - 0.4, y1: top, material: 'wood' });
      soupAt(mx, mz).box(len, rim - floor + 0.3, 0.16, shade(EARTH, 0.6), ...on(len / 2, 0.14).toSpliced(1, 0, (rim + floor) / 2 - 0.1), 0, rot); // tahtaların arkasındaki toprak; gölgeyi bu atar
      for (let row = 0; row < 7; row++) for (let s = 0; s < len;) { // yatık tahtalar
        const w = Math.min(range(1.2, 2.4), len - s), [px, pz] = on(s + w / 2, 0), y = terrain(...on(s + w / 2, -0.9)) + 0.1 + row * 0.2;
        if (y < rim + 0.12 && rnd() > 0.07) put('plank', px, y, pz, w - 0.02, 0.185, 0.04, jit(0.05), rot + jit(0.012), jit(0.015), range(0.5, 1)); s += w;
      }
      for (let s = 0.4; s < len; s += range(1.1, 1.7)) { const [px, pz] = on(s, -0.07), y = terrain(...on(s, -0.9)); put('log', px, y + 0.62, pz, 0.08, 1.45, 0.08, jit(0.04), rnd() * 3, jit(0.04), range(0.4, 0.7)); }
      for (let row = 0; row < 2; row++) for (let s = 0.2 + row * 0.25; s < len - 0.1; s += range(0.6, 0.68)) { const [px, pz] = on(s, 0.24 + row * 0.03); if (rnd() > 0.05 + row * 0.1) put('bag', px, Math.max(rim + 0.05, floor + 0.7) + row * 0.19 + jit(0.015), pz, 0.7, 0.24, 0.42, jit(0.08), rot + jit(0.12), jit(0.06), range(0.6, 1.05)); }
    }
  }
  for (let i = 1; i < TRENCH.length; i++) { // çamura gömülü ızgara tahtalar
    const [ax, az, as] = TRENCH[i - 1], [bx, bz, bs] = TRENCH[i], len = bs - as, rot = Math.atan2(-(bz - az), bx - ax);
    for (let s = 0.3; s < len; s += 0.24) if (rnd() > 0.16) { const x = lerp(ax, bx, s / len), z = lerp(az, bz, s / len); put('plank', x, terrain(x, z) + 0.012, z, 0.17, 0.04, range(1.0, 1.3), jit(0.03), rot + jit(0.07), jit(0.04), range(0.45, 0.8)); }
  }
  { // kütük çatılı bölüm
    const [ax, az, as] = TRENCH[3], [bx, bz, bs] = TRENCH[4], len = bs - as, rot = Math.atan2(-(bz - az), bx - ax), x = (ax + bx) / 2, z = (az + bz) / 2, y = terrain(x, z) + 2.12, dx = Math.cos(rot), dz = -Math.sin(rot);
    for (let s = -1.7; s <= 1.7; s += 0.2) put('log', x + dx * s, y + jit(0.02), z + dz * s, 0.2, 3.3, 0.2, PI / 2 + jit(0.03), rot + jit(0.04), 0, range(0.45, 0.75));
    for (const k of [-1, 1]) for (const s of [-1.6, 0, 1.6]) put('log', x + dx * s - dz * k * 1.22, y - 0.55, z + dz * s + dx * k * 1.22, 0.15, 1.1, 0.15, 0, 0, 0, 0.6);
    for (let i = 0; i < 26; i++) { const s = jit(1.6), o = jit(1.2); put('bag', x + dx * s - dz * o, y + 0.2 + (rnd() < 0.3 ? 0.17 : 0), z + dz * s + dx * o, 0.62, 0.24, 0.42, jit(0.1), rnd() * 3, jit(0.1), range(0.55, 1)); }
    solids.push({ x, z, hw: 1.8, hd: 1.6, rot, y0: y - 0.12, y1: y + 0.35, material: 'wood' });
    roofs.push([x, z, rot, 3.6, 2.2]);
  }
  coil(wire, terrain, [-49.5, -39], [-60, -28.4], 0.34); coil(wire, terrain, [-44, -40.5], [-49.5, -39], 0.34);
  props.push({ type: 'crate', x: -62.6, z: -37.6, rot: 0.9 }, { type: 'crate', x: -49.4, z: -49.2, rot: 0.3 });
  for (const [x, z, r, w, h, m] of [[-48.6, -43, 0.9, 2.1, 1.15, 'sandbag'], [-64, -37.5, 1.3, 1.9, 1.1, 'log'], [-53.5, -29.4, 0.5, 2.2, 1.2, 'sandbag'], [-46.4, -50.6, 2.0, 1.8, 1.15, 'wood']]) cover(x, z, r, w, h, m);
}
/** Dikenli tel helezonu ve kazıkları. */
function coil(wire, terrain, [ax, az], [bx, bz], radius) {
  const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len; let prev = null;
  for (let a = 0; a * 0.075 < len; a += TAU / 8) {
    const s = a * 0.075 + Math.cos(a) * 0.18, r = radius * (0.86 + 0.16 * Math.sin(a * 0.23)), o = Math.cos(a) * r, x = ax + dx * s - dz * o, z = az + dz * s + dx * o, p = [x, terrain(ax + dx * s, az + dz * s) + radius * 0.85 + Math.sin(a) * r, z];
    if (prev) wire.push(...prev, ...p);
    prev = p;
  }
  for (let s = 0; s < len; s += 3) { const x = ax + dx * s, z = az + dz * s, y = terrain(x, z), l = jit(0.12); wire.push(x, y, z, x + l, y + 0.95, z, x + 0.03, y, z, x + l + 0.03, y + 0.95, z); }
}

const PLASTER = { beige: [0.150, 0.138, 0.114, -0.2], grey: [0.128, 0.127, 0.119, -0.15], green: [0.108, 0.121, 0.106, -0.3], pale: [0.165, 0.158, 0.142, -0.25], ochre: [0.142, 0.115, 0.080, -0.28] }, INNER = [0.088, 0.086, 0.078, -1.12], DUSK = [0.070, 0.067, 0.060, 0.02];

function buildTown(kit) {
  const { solids, soupAt, soots, heap, scrap, roofs, drape, burn, groundY, wire, cover, props } = kit;
  const frame = (key) => { const [x, z, rot] = SITE[key]; return createFrame(soupAt(x, z), solids, x, FLOOR, z, rot, soupAt(x, z, true)); };
  const floorOf = (F, w, d, tone = DUSK) => F.box(w, 0.06, d, tone, 0, 0, 0);
  const scorch = (F, ...spots) => spots.forEach(([x, z, w]) => soots.push(F.matrix(x, 0.04, z, -PI / 2, 0, rnd() * 3).scale(new THREE.Vector3(w, w * range(0.7, 1.2), 1)))); // döşemede yanık ve çürük izi
  const world = (F, lx, lz, y = 0) => { const [x, z] = F.at(lx, lz); return [x, F.y + y, z]; };
  const pile = (F, lx, lz, hw, hd, h, ry = 0, o) => { const [x, z] = F.at(lx, lz); heap(x, z, hw, hd, F.rot + ry, h, o); };
  const litter = (F, lx, lz, rx, rz, n, big) => { const [x, z] = F.at(lx, lz); const soup = kit.soupAt(x, z, true), top = (px, pz) => groundY(px, pz) + 0.05; rubble(soup, top, x, z, rx, rz, F.rot, n, big); rubble(soup, top, x, z, rx * 1.1, rz * 1.1, F.rot, n * 2, 0.15); }; // iri parça ve ezilmiş sıva

  { // Beş katlı apartman: doğu ucu çökmüş, zemin katı baştan başa geçilir
    const F = frame('flats'), w = 28, d = 11.4, X = w / 2, Z = d / 2, top = (x) => (x < 3.6 ? 14.5 : x < 6.4 ? 11.4 - (x - 3.6) * 0.8 : x < 9.6 ? 8.6 - (x - 6.4) * 0.9 : 5.4 - (x - 9.6) * 0.75), out = PLASTER.beige, o = { h: 14.5, out, inn: INNER, soots };
    const grid = (skip) => { const list = []; for (let k = 1; k < 5; k++) for (let i = 0; i < 10; i++) { const p = -12.4 + i * 2.72; if (!skip(p, k)) list.push(win(p, 1.35, k * 2.8 + 0.9, k * 2.8 + 2.3, pick(['frame', 'frame', 'dark', 'burnt', 'empty', 'boards']))); } return list; };
    const south = wall(F, [-X, Z, X, Z], { ...o, top, holes: [win(-12.4), door(-9.7, 1.45), win(-7, 1.4, 0.95, 2.35, 'frame'), breach(-1.2, 2.3, 2.45), win(2.1, 1.4), win(6.6, 1.35, 0.95, 2.35, 'boards'), ...grid((p, k) => k === 2 && p < -11)] });
    wall(F, [X, Z, X, -Z], { ...o, top: () => 2.1 });
    wall(F, [X, -Z, -X, -Z], { ...o, top, holes: [win(-12.3, 1.35), breach(-7.6, 1.9, 2.4), door(0.6, 1.4), win(3, 1.3), win(6.8, 1.35, 0.95, 2.35, 'dark'), ...grid(() => false)] });
    wall(F, [-X, -Z, -X, Z], { ...o, holes: [win(2.6, 1.4), win(-2.6, 1.4, 0.95, 2.35, 'frame'), win(0, 1.2, 6.6, 8, 'burnt')] });
    wall(F, [3.8, Z, 3.8, -Z], { h: 13.5, t: 0.2, out: INNER, base: 0, top: (z) => 10.5 + 2 * Math.sin(z), solid: 'concrete' }); // çöken bölümün kesiti: odaların içi görünür
    wall(F, [-4.6, Z, -4.6, -Z], { h: 2.8, t: 0.2, out: INNER, base: 0, holes: [door(2.9), breach(-3, 1.7, 2.2)] });
    wall(F, [-X, 0.4, -4.6, 0.4], { h: 2.8, t: 0.16, out: INNER, base: 0, holes: [door(-11.4), breach(-6.3, 1.5, 2.2)] });
    wall(F, [-4.6, -0.6, 3.8, -0.6], { h: 2.8, t: 0.16, out: INNER, base: 0, holes: [breach(-2.6, 2.4, 2.4), door(2.6)] });
    floorOf(F, w, d);
    for (let k = 1; k <= 5; k++) { const x1 = k === 5 ? 3.4 : [0, 11.2, 8, 5.2, 3.9][k]; slab(F, -X + 0.1, x1, -Z + 0.1, Z - 0.1, k * 2.8, { torn: [0, 0.55], color: k === 1 ? shade(CONCRETE, 0.42) : shade(CONCRETE, 0.7), solid: k === 1 }); }
    for (const [x, y, z, rz, l] of [[6.6, 8.5, -1.5, -0.95, 4.2], [8.8, 5.4, 2, -1.1, 3.6], [10.8, 2.6, -2.4, -0.6, 4.4]]) F.box(l, 0.22, 4.4, shade(CONCRETE, 0.8), x, y, z, jit(0.1), jit(0.1), rz); // sarkan döşemeler
    for (let i = 0; i < 26; i++) { const x = range(4, 11), y = top(x) - range(0.3, 3), [wx, wy, wz] = world(F, x, jit(5), y); wire.push(wx, wy, wz, wx + jit(0.8), wy - range(0.3, 1.4), wz + jit(0.5)); }
    for (const [p, k] of [[-7, 1], [-4.3, 2], [-9.7, 3], [-1.5, 4], [1.2, 2]]) { // balkonlar
      const s = p + X, y = k * 2.8, tone = pick([PLASTER.green, PLASTER.ochre, CONCRETE]); south.box(2.5, 0.14, 1.05, CONCRETE, s, y + 0.02, 0.62);
      if (rnd() < 0.8) south.box(2.5, 0.85, 0.05, shade(tone, 0.8).with(3, 0.05), s, y + 0.55, 1.12, jit(0.05), 0, jit(0.04)); for (const e of [-1.22, 1.22]) south.box(0.05, 0.9, 1.0, shade(tone, 0.7).with(3, 0.05), s + e, y + 0.5, 0.62);
    }
    // Kör pencerelerin arasında tek sönük ışık
    south.box(1.2, 1.3, 0.02, [0.03, 0.016, 0.008, 1.1], 7.1, 5.6 + 1.6, -0.12); drape(south.matrix(6.8, 5.6 + 2.25, 0.02), 0.62, 1.25, [0.10, 0.085, 0.07], 0.15);
    drape(south.matrix(9.7, 8.4 + 2.3, 0.2), 1.15, 1.9, [0.17, 0.165, 0.15]); drape(south.matrix(7, 2.35, 0.1), 1.0, 1.5, [0.15, 0.14, 0.125]);
    { const [ax, ay, az] = world(F, 0, Z + 1.05, 12.2), [bx, , bz] = world(F, -3, Z + 1.05, 12.2); wire.push(ax, ay, az, bx, ay, bz); } // çamaşır ipi, dördüncü kat balkonu
    [[-0.5, 0.55, 0.8, [0.14, 0.14, 0.135]], [-1.3, 0.5, 0.95, [0.07, 0.08, 0.1]], [-2.2, 0.75, 0.6, [0.13, 0.05, 0.045]]].forEach(([lx, cw, ch, tone]) => drape(F.matrix(lx, 12.2, Z + 1.05), cw, ch, tone));
    pile(F, 8.8, 0.4, 4.2, 4.6, 2.5, 0, { chunks: 44, big: 1.7 }); pile(F, 9.4, Z + 1.9, 2.8, 1.2, 1.2, 0.15, { chunks: 22, big: 1.0 }); pile(F, 12, -Z - 1.7, 2.1, 1.1, 1.1, -0.2, { chunks: 16, big: 0.9 });
    litter(F, -1, 2.6, 3.6, 2.6, 42, 0.32); litter(F, -9.5, -2.6, 4.2, 2.4, 40, 0.28); litter(F, -9, 3, 4.2, 2.2, 40, 0.25); litter(F, 0, -3.4, 3.8, 2.2, 34, 0.35); scorch(F, [-1.4, 2.8, 4.2], [-7.5, -2.8, 3.8], [-11.6, 2.4, 3.4], [1.4, -3, 3], [-6, 3.4, 2.4]);
    sofa(F, -12.6, 4.4, 0.05); table(F, -9, -4.3, 0.2, true); shelf(F, -13.4, -2.2, PI / 2); stove(F, 3.2, 2.2, -PI / 2); bed(F, -11.6, -4.7, 0.06); table(F, 0.4, 4.1, 0.5, false); shelf(F, 3.35, -3.2, PI / 2); F.box(1.2, 0.02, 1.8, [0.07, 0.035, 0.03, 0.02], -11.2, 0.045, 2.4, 0, 0.2);
    roofs.push([...F.at(-5.1, 0), F.rot, 17.8, d]);
  }
  { // Okulun salonu: iki kat yüksekliğinde, çatısı yarı çökmüş; üç çıkış
    const F = frame('hall'), X = 10, Z = 6, o = { h: 6.6, out: PLASTER.green, inn: INNER, soots, storey: 3.4 }, tall = (p, kind = 'empty') => win(p, 1.5, 1.0, 4.1, kind), top = (x) => (x > 2.4 ? 6.6 - (x - 2.4) * 0.66 + 0.5 * Math.sin(x * 2) : 7);
    wall(F, [-X, Z, X, Z], { ...o, top, holes: [tall(-8.3, 'frame'), tall(-5.4), door(-2.6, 1.7), tall(0.4), tall(3.4, 'frame'), breach(6.9, 2.6, 2.7)] });
    wall(F, [X, Z, X, -Z], { ...o, top: (z) => (z > 0 ? 1.5 + z * 0.12 : 1.5 - z * 0.45), holes: [door(-3.6, 1.5)] });
    wall(F, [X, -Z, -X, -Z], { ...o, top: (x) => (x > 5 ? 4.4 : 7), holes: [tall(-8.2), tall(-5.2, 'boards'), breach(-1.5, 2.0, 2.5), tall(1.6), tall(4.8), tall(7.6)] });
    wall(F, [-X, -Z, -X, Z], { ...o, h: 7.4, top: (z) => 7.4 - Math.abs(z) * 0.14, holes: [door(-2.8, 1.5), tall(2.4, 'burnt')] });
    wall(F, [-3.9, -Z, -3.9, Z], { h: 3.2, t: 0.18, out: INNER, base: 0, top: (z) => (z > 3 ? 1.4 : 4), holes: [door(-3.4, 1.4), breach(1.2, 2.1, 2.4)] });
    floorOf(F, X * 2, Z * 2, [0.062, 0.05, 0.036, 0.06]);
    for (const [x, z] of [[0.6, -2.1], [0.4, 2.3], [5.6, -2.2]]) { F.box(0.42, 6, 0.42, PLASTER.pale.with(3, -1.3), x, 3, z); F.solid(x, z, 0.21, 0.21, 0, -0.3, 6, 'concrete', { thin: true }); }
    F.box(0.42, 1.5, 0.42, CONCRETE, 5.7, 0.7, 2.4, 0.1); F.solid(5.7, 2.4, 0.21, 0.21, 0, -0.3, 1.4, 'concrete', { thin: true });
    for (let i = 0; i < 8; i++) { const x = -9.4 + i * 2.4, down = i > 4; F.box(0.16, 0.34, down ? 7 : 12.2, SOOT, x, down ? 3.6 : 6.7, down ? jit(1.5) : 0, down ? range(0.45, 0.75) * (i % 2 ? 1 : -1) : 0, jit(0.05)); }
    slab(F, -X + 0.1, 0.2, -Z + 0.1, Z - 0.1, 6.9, { t: 0.14, torn: [0, 0.9], color: shade(CONCRETE, 0.35) });
    pile(F, 7.6, 1.7, 1.7, 1.5, 1.35, 0.3, { chunks: 26, big: 0.9 }); pile(F, 2.6, -4.6, 1.2, 0.7, 0.95, 0.2, { chunks: 12, big: 0.6 }); scorch(F, [1, 0.6, 5], [5, -2.6, 4], [-6.6, -3, 3], [-7.4, 3.4, 3.4]); litter(F, 3, 0, 5.6, 5, 90, 0.42); litter(F, -7, 0, 2.7, 5.4, 44, 0.28);
    F.box(3.2, 1.2, 0.05, [0.022, 0.034, 0.029, 0.15], -7.2, 1.75, -Z + 0.24, 0, 0, 0.05); // kara tahta
    for (const [x, z, r, over] of [[-8.6, 1.6, 0.2, 0], [-6.4, 2.4, -0.1, 1], [-8.4, 4.3, 0.1, 0], [-5.4, 4.6, 0.7, 1], [-6.8, -1.2, 0.3, 1], [2.4, 3.6, 1.2, 1]]) desk(F, x, z, r, over);
    drape(F.matrix(-5.95, 4.0, Z + 0.05), 0.9, 2.5, [0.12, 0.125, 0.115]);
    roofs.push([...F.at(-4.9, 0), F.rot, 10.2, 12]);
  }
  { // Dükkân: vitrini boş, arkası depo
    const F = frame('shop'), X = 6, Z = 4.3, o = { h: 3.7, out: PLASTER.pale, inn: INNER, soots };
    const front = wall(F, [-X, Z, X, Z], { ...o, holes: [win(-4, 2.6, 0.5, 2.6), door(-1.2, 1.5), win(2.9, 3.6, 0.5, 2.6)] });
    wall(F, [X, Z, X, -Z], { ...o, top: (z) => (z < -1 ? 2.2 + z * 0.3 : 3.7), holes: [breach(1.6, 1.9, 2.4)] });
    wall(F, [X, -Z, -X, -Z], { ...o, top: (x) => (x > 2.6 ? 1.3 : 3.7), holes: [door(-3.4), win(0.4, 1.2, 1.1, 2.2)] });
    wall(F, [-X, -Z, -X, Z], { ...o, holes: [win(1.6, 1.4, 0.95, 2.3, 'boards'), win(-2.6, 1.1, 1.1, 2.2)] });
    wall(F, [-X, -1.5, 2.6, -1.5], { h: 3, t: 0.16, out: INNER, base: 0, holes: [door(-0.6), breach(-4.3, 1.5, 2.1)] });
    floorOf(F, 12, 8.6);
    slab(F, -X, 2.4, -Z, Z, 3.05, { torn: [0, 0.7], color: shade(CONCRETE, 0.42) }); F.box(4.2, 0.2, 4.2, shade(CONCRETE, 0.75), 4.2, 1.5, -2.2, 0.35, 0.1, -0.62); F.solid(4.7, -2.5, 1.1, 1.4, 0.1, 0, 1.5, 'concrete');
    front.box(7, 0.7, 0.12, mixed(RUST, ASH, 0.3), 7.6, 3.15, 0.3, 0.05, 0, -0.07); // yazısı sökülmüş tabela
    front.box(4, 0.05, 1.2, RUST, 9, 2.75, 0.8, 0.42, 0, 0.02);
    F.box(3, 1.0, 0.6, TIMBER, -2.6, 0.5, 1.0, 0, 0.12); F.solid(-2.6, 1.0, 1.5, 0.3, 0.12, -0.2, 1.0, 'wood');
    shelf(F, -5.5, 2.2, PI / 2); shelf(F, 1.6, 0.2, 0.15); shelf(F, 1.9, -3.5, 0.2, true); shelf(F, -5.2, -3.4, PI / 2); scorch(F, [-1.6, 2.6, 3.4], [2.6, 1, 3], [-3, -3, 3]); litter(F, 0, 1.6, 5.4, 2.4, 46, 0.22); litter(F, 4.2, -2, 1.8, 2, 22, 0.55); litter(F, 1, 6, 5, 1.2, 26, 0.3);
    roofs.push([...F.at(-1.8, 0), F.rot, 8.4, 8.6]);
  }
  { // Tek katlı ev: çatısı yanmış, bir yanında kiremit kalmış
    const F = frame('home'), X = 5.5, Z = 4.3, o = { h: 2.9, out: PLASTER.ochre, inn: INNER, soots };
    wall(F, [-X, Z, X, Z], { ...o, holes: [win(-3.6, 1.2, 0.95, 2.2, 'frame'), door(-0.8), win(2.8, 1.3, 0.95, 2.2)] });
    wall(F, [X, Z, X, -Z], { ...o, h: 5.2, top: (z) => (z < -1 ? 2.9 : 5.1 - Math.abs(z) * 0.5), holes: [breach(-2.2, 1.9, 2.3), win(2, 1.2, 0.95, 2.2)] });
    wall(F, [X, -Z, -X, -Z], { ...o, top: (x) => (x > 2 ? 1.1 : 2.9), holes: [win(-3.4, 1.3, 0.95, 2.2), door(0.4)] });
    wall(F, [-X, -Z, -X, Z], { ...o, h: 5.2, top: (z) => 5.1 - Math.abs(z) * 0.5, holes: [win(1.8, 1.2, 0.95, 2.2, 'boards'), win(-2, 1.2, 0.95, 2.2)] });
    wall(F, [-X, 0.3, 5.5, 0.3], { h: 2.8, t: 0.16, out: INNER, base: 0, top: (x) => (x > 3 ? 1 : 3), holes: [door(-3.6), breach(1.6, 1.7, 2.3)] });
    wall(F, [-1.7, -Z, -1.7, 0.3], { h: 2.8, t: 0.16, out: INNER, base: 0, holes: [door(-1.5)] });
    floorOf(F, 11, 8.6, [0.055, 0.044, 0.032, 0.05]);
    slab(F, -X, 0.8, -Z, Z, 2.85, { t: 0.08, torn: [0, 0.6], color: shade(TIMBER, 0.6) });
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) if (i < 5 || rnd() < 0.6) F.box(0.1, 0.16, 5.3, SOOT, -5.2 + i * 1.15, 3.95, s * 2.3, s * 0.49 + (i > 5 ? jit(0.15) : 0));
    for (let i = 0; i < 5; i++) if (i !== 2) F.box(1.28, 0.05, 5.4, mixed(ASH, SOOT, 0.55), -5.1 + i * 1.3, 4.08, 2.35, 0.49, 0, jit(0.02));
    F.box(3.2, 0.05, 5.2, mixed(ASH, SOOT, 0.6), -4.2, 4.08, -2.35, -0.49); F.box(0.8, 2.6, 0.8, [0.09, 0.045, 0.034, -0.95], -2.6, 4.4, -0.6);
    stove(F, -2.3, -3.6, PI); bed(F, 3.7, 3.3, 0.08); table(F, -3.8, 3.2, 0.1, false); sofa(F, 2.2, -1.0, 0.4); shelf(F, -5.1, 2.0, PI / 2); scorch(F, [2.4, -2, 3.6], [-2, 2.4, 3], [-4, -2, 2.6]); litter(F, 3.4, -2.6, 2, 1.6, 30, 0.45); litter(F, -1, 1.8, 4, 2, 18, 0.25);
    drape(F.matrix(2.55, 2.2, Z + 0.1), 0.65, 1.35, [0.16, 0.13, 0.12]);
    for (let i = 0; i < 9; i++) { const [x, z] = F.at(-8 + i * 1.9 + jit(0.15), 7.1 + Math.sin(i) * 0.15), y = groundY(x, z); if (i === 3 || i === 4) continue; F.soup.box(1.75, range(0.6, 0.95), 0.05, mixed(TIMBER, ASH, 0.3), x, y + 0.42, z, jit(0.12), F.rot + jit(0.05), jit(0.05)); } // bahçe çiti (yıkık, geçilir boşluklu)
    F.solid(-6, 7.1, 2.75, 0.08, 0, -0.5, 0.65, 'wood').solid(4.6, 7.1, 3.6, 0.08, 0, -0.5, 0.65, 'wood');
    roofs.push([...F.at(-2.4, 0), F.rot, 6.2, 8.6]);
  }
  { // Girilmeyen dört katlı blok: batı yarısı yerle bir
    const F = frame('block'), X = 12.5, Z = 5.5, top = (x) => (x > -1 ? 12 : x > -4 ? 9 + x * 0.5 : 4.6 + (x + 4) * 0.32), o = { h: 12, out: PLASTER.grey, inn: INNER, soots, solid: null };
    const holes = (low) => { const list = []; for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) list.push(win(-11.2 + i * 2.8, 1.4, k * 2.8 + (k ? 0.9 : 1.1), k * 2.8 + 2.35, k ? pick(['burnt', 'burnt', 'frame', 'dark', 'empty']) : low)); return list; };
    const S = wall(F, [-X, Z, X, Z], { ...o, top, holes: holes('boards') }); wall(F, [X, Z, X, -Z], { ...o, holes: [win(0, 1.2, 6.6, 8, 'dark')] }); wall(F, [X, -Z, -X, -Z], { ...o, top, holes: holes('dark') }); wall(F, [-X, -Z, -X, Z], { ...o, top: () => 1.9 });
    wall(F, [-0.8, Z, -0.8, -Z], { h: 11, t: 0.2, out: INNER, base: 0, solid: null, top: (z) => 9.4 + Math.sin(z * 1.4) }); wall(F, [-0.8, 0, X, 0], { h: 11.6, t: 0.2, out: INNER, base: 0, solid: null });
    for (let k = 1; k <= 4; k++) slab(F, [0, -7, -3.4, -1, -0.6][k], X - 0.1, -Z + 0.1, Z - 0.1, k * 2.8, { torn: [0.6, 0], color: shade(CONCRETE, 0.6), solid: false });
    for (const [x, y, rz] of [[-3.8, 6.4, 0.9], [-6.6, 3.4, 0.7]]) F.box(4, 0.22, 5, shade(CONCRETE, 0.8), x, y, jit(1), 0.08, 0.05, rz);
    F.solid(0, 0, X + 0.15, Z + 0.15, 0, -0.5, 4.4, 'concrete').solid(5.9, 0, 6.7, Z + 0.15, 0, 4.4, 12, 'concrete');
    pile(F, -8.6, Z + 1.7, 3.4, 1.4, 1.5, 0.1, { chunks: 26, big: 1.1 }); pile(F, -X - 1.6, 0.6, 1.3, 3, 1.3, 0.1, { chunks: 20, big: 1 }); litter(F, -4, Z + 4, 7, 2, 40, 0.5);
    for (const k of [1, 2]) S.box(2.5, 0.14, 1, CONCRETE, 18.2, k * 2.8, 0.6, 0, 0, k === 2 ? -0.25 : 0);
    burn(...world(F, 4.2, Z - 0.6, 6.7), 1.1); drape(S.matrix(21, 5.1, 0.2), 1.2, 1.8, [0.09, 0.095, 0.1]);
  }
  { // Üç katlı köşe binası
    const F = frame('corner'), X = 6, Z = 5, o = { h: 9.4, out: PLASTER.ochre, inn: INNER, soots, solid: null }, row = (n, w0, low) => { const list = []; for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) list.push(win(w0 + i * 2.6, 1.3, k * 2.9 + 0.95, k * 2.9 + 2.45, k ? pick(['burnt', 'frame', 'empty', 'dark']) : low)); return list; };
    wall(F, [-X, Z, X, Z], { ...o, top: (x) => (x < -2 ? 6.6 + x * 0.35 : 9.4), holes: row(4, -3.9, 'boards') }); wall(F, [X, Z, X, -Z], { ...o, holes: row(3, -2.6, 'dark') }); wall(F, [X, -Z, -X, -Z], { ...o, top: (x) => (x < 1 ? 5.4 : 9.4), holes: row(4, -3.9, 'boards') }); wall(F, [-X, -Z, -X, Z], { ...o, top: (z) => 5.2 + z * 0.2, holes: row(3, -2.6, 'burnt') });
    slab(F, -X, X, -Z, Z, 2.9, { solid: false }); slab(F, -1, X, -Z, Z, 5.8, { torn: [0.7, 0], solid: false }); slab(F, 1.6, X, -Z, Z, 8.9, { torn: [0.7, 0], solid: false }); wall(F, [0, Z, 0, -Z], { h: 8, t: 0.2, out: INNER, base: 0, solid: null });
    F.solid(0, 0, X + 0.15, Z + 0.15, 0, -0.5, 5, 'concrete').solid(3, 0, 3.1, Z + 0.15, 0, 5, 9.4, 'concrete'); pile(F, -X - 1.2, 2.4, 1.1, 2, 1.25, 0, { chunks: 16 });
  }
  { // Çatısı duran, kapısı çivili ev
    const F = frame('cabin'), X = 4.7, Z = 3.8, o = { h: 2.8, out: PLASTER.green, soots, solid: null };
    wall(F, [-X, Z, X, Z], { ...o, holes: [win(-2.8, 1.1, 0.95, 2.1, 'boards'), { ...door(0.2, 1), kind: 'boards' }, win(2.9, 1.1, 0.95, 2.1, 'boards')] }); wall(F, [X, Z, X, -Z], { ...o, h: 5, top: (z) => 4.9 - Math.abs(z) * 0.55, holes: [win(0, 1.1, 0.95, 2.1, 'dark')] });
    wall(F, [X, -Z, -X, -Z], { ...o, holes: [win(-2, 1.1, 0.95, 2.1, 'burnt'), win(2, 1.1, 0.95, 2.1, 'boards')] }); wall(F, [-X, -Z, -X, Z], { ...o, h: 5, top: (z) => 4.9 - Math.abs(z) * 0.55, holes: [win(0.4, 1.1, 0.95, 2.1, 'boards')] });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) if (s < 0 || i !== 3) F.box(2.06, 0.06, 4.9, mixed(SOOT, ASH, 0.35), -4.1 + i * 2.05, 3.8, s * 2.1, s * 0.5, 0, jit(0.015)); else F.box(0.1, 0.14, 4.9, SOOT, 2, 3.75, 2.1, 0.5);
    F.box(0.6, 1.8, 0.6, [0.09, 0.045, 0.034, -0.95], 2.6, 4.6, -1); F.solid(0, 0, X + 0.15, Z + 0.15, 0, -0.5, 4, 'concrete');
  }
  // Duvar dipleri kalmış evler: içinden geçilir
  for (const [key, out, tops] of [['shell', PLASTER.pale, [1.5, 2.6, 1.1, 2.2]], ['ruin', PLASTER.ochre, [2.5, 1.2, 2.8, 1.4]]]) {
    const F = frame(key), X = SITE[key][3] / 2, Z = SITE[key][4] / 2, rag = (k, e) => (p) => tops[k] + 0.75 * Math.sin(p * 1.7 + k) + 0.4 * Math.sin(p * 3.7) + e;
    wall(F, [-X, Z, X, Z], { h: 3.1, out, inn: INNER, top: rag(0, 0), holes: [breach(1.2, 2.2, 3), win(-2.6, 1.2)] }); wall(F, [X, Z, X, -Z], { h: 3.1, out, inn: INNER, top: rag(1, 0), holes: [win(0.4, 1.2)] });
    wall(F, [X, -Z, -X, -Z], { h: 3.1, out, inn: INNER, top: rag(2, 0), holes: [breach(-2.2, 1.9, 3), win(1.8, 1.2)] }); wall(F, [-X, -Z, -X, Z], { h: 3.1, out, inn: INNER, top: rag(3, 0), holes: [breach(1, 1.7, 3)] });
    floorOf(F, X * 2, Z * 2); F.box(0.9, 3.8, 0.8, [0.09, 0.045, 0.034, -0.95], 0.4, 1.9, -0.4); F.solid(0.4, -0.4, 0.45, 0.4, 0, -0.3, 3.8, 'concrete'); // ayakta kalan soba bacası
    litter(F, 0, 0, X, Z, 46, 0.5); pile(F, -X * 0.55, -Z * 0.5, 0.95, 0.75, 0.8, 0.4, { chunks: 10, big: 0.5 }); for (let i = 0; i < 4; i++) F.box(0.14, 0.14, range(2.6, 4.4), SOOT, jit(2.4), range(0.3, 0.9), jit(1), range(-0.35, 0.35), rnd() * 3); bed(F, X * 0.5, Z * 0.5, 0.3);
  }
  { // Garaj ve durak
    const F = frame('garage'), o = { h: 2.7, out: [0.1, 0.06, 0.046, -0.95], solid: null }; wall(F, [-3.7, 2.8, 3.7, 2.8], { ...o, holes: [{ ...door(0, 2.6), kind: 'dark' }] }); wall(F, [3.7, 2.8, 3.7, -2.8], o); wall(F, [3.7, -2.8, -3.7, -2.8], o); wall(F, [-3.7, -2.8, -3.7, 2.8], o);
    F.box(7.8, 0.16, 6, shade(CONCRETE, 0.8), 0, 2.78, 0, 0.03); F.box(1.35, 2.2, 0.06, RUST, 1.6, 1.1, 3.2, 0, -0.9); F.solid(0, 0, 3.85, 2.95, 0, -0.5, 2.8, 'concrete');
    const K = frame('kiosk'), steel = [0.055, 0.07, 0.068, 0.35]; wall(K, [-2.1, -1.1, 2.1, -1.1], { h: 2.4, t: 0.12, out: steel, solid: 'metal' }); wall(K, [2.1, 1.0, 2.1, -1.1], { h: 2.4, t: 0.12, out: steel, solid: 'metal', holes: [win(0, 1, 1, 1.9)] }); wall(K, [-2.1, -1.1, -2.1, 1.0], { h: 2.4, t: 0.12, out: steel, solid: 'metal', top: (z) => 1.6 + z * 0.5 });
    K.box(4.7, 0.1, 2.7, RUST, 0.1, 2.42, 0, 0.1, 0, 0.05); K.box(3, 0.08, 0.4, TIMBER, 0, 0.45, -0.7); // otobüs durağı
  }
  for (const [x, z, r, w, h, m] of [[-52.7, -5.9, 0.4, 1.7, 1.1, 'wood'], [-12.6, 25.6, 0.9, 1.8, 1.15, 'wood'], [57.4, 21, 1.4, 1.6, 1.1, 'wood'], [-39.4, 3.6, 0.2, 2.2, 1.2, 'sandbag'], [15.2, -2.4, 1.1, 2, 1.15, 'concrete']]) cover(x, z, r, w, h, m);
  props.push({ type: 'barrel', x: -33.6, z: -13.4, rot: 1 }, { type: 'crate', x: 25.6, z: -12, rot: 0.4 });
}

// --- eşya: kaba, kirli, ucuz ---
const CLOTH = [0.075, 0.062, 0.05, 0.02];
export function table(F, x, z, r, over) { const m = (w, h, d, lx, y, lz) => F.fine.add(new THREE.BoxGeometry(w, h, d), F.matrix(x, over ? 0.42 : 0, z, over ? PI / 2 : 0, r).multiply(pose(lx, y, lz)), mixed(TIMBER, ASH, 0.2)); m(1.3, 0.05, 0.8, 0, over ? -0.02 : 0.74, 0); for (const a of [-0.58, 0.58]) for (const b of [-0.33, 0.33]) m(0.06, 0.72, 0.06, a, over ? 0.36 : 0.37, b); F.solid(x, z, 0.65, over ? 0.35 : 0.4, r, 0, over ? 0.85 : 0.78, 'wood'); }
export function desk(F, x, z, r, over) { const M = F.matrix(x, over ? 0.3 : 0, z, 0, r, over ? PI / 2 - 0.1 : 0), m = (w, h, d, c, ...p) => F.fine.add(new THREE.BoxGeometry(w, h, d), M.clone().multiply(pose(...p)), c); m(0.5, 0.03, 1.0, [0.085, 0.072, 0.05, 0.1], 0, 0.62, 0, 0, 0, 0.12); m(0.34, 0.03, 0.95, [0.085, 0.072, 0.05, 0.1], 0.55, 0.38, 0); for (const k of [-0.42, 0.42]) { m(0.05, 0.6, 0.05, STEEL, -0.15, 0.3, k); m(0.75, 0.04, 0.05, STEEL, 0.25, 0.05, k); m(0.05, 0.36, 0.05, STEEL, 0.55, 0.2, k); } }
export function bed(F, x, z, r) { const m = (w, h, d, c, ...p) => F.fine.add(new THREE.BoxGeometry(w, h, d), F.matrix(x, 0, z, 0, r).multiply(pose(...p)), c); for (const e of [-0.95, 0.95]) { for (const k of [-0.4, 0.4]) m(0.04, 0.9, 0.04, RUST, e, 0.45, k); for (const y of [0.55, 0.72, 0.88]) m(0.03, 0.03, 0.8, RUST, e, y, 0); } m(1.9, 0.04, 0.8, RUST, 0, 0.4, 0); m(1.8, 0.14, 0.78, CLOTH, 0.05, 0.47, 0.06, 0.08); }
export function sofa(F, x, z, r) { const m = (w, h, d, c, ...p) => F.fine.add(new THREE.BoxGeometry(w, h, d), F.matrix(x, 0, z, 0, r).multiply(pose(...p)), c), c = [0.065, 0.04, 0.034, 0.02]; m(1.9, 0.4, 0.8, c, 0, 0.22, 0); m(1.9, 0.5, 0.2, shade(c, 0.8), 0, 0.6, 0.34, -0.12); for (const e of [-0.95, 0.95]) m(0.18, 0.6, 0.8, shade(c, 0.85), e, 0.3, 0); F.solid(x, z, 1.02, 0.42, r, 0, 0.82, 'wood'); }
export function stove(F, x, z, r) { F.box(0.62, 0.85, 0.6, mixed(WHITE, RUST, 0.45), x, 0.43, z, 0, r).box(0.5, 0.4, 0.02, BLACK, x + Math.sin(r) * 0.31, 0.4, z + Math.cos(r) * 0.31, 0, r).solid(x, z, 0.31, 0.3, r, 0, 0.86, 'metal'); }
export function shelf(F, x, z, r, over) { const M = F.matrix(x, over ? 0.24 : 0, z, over ? PI / 2 : 0, r), m = (w, h, d, ...p) => F.fine.add(new THREE.BoxGeometry(w, h, d), M.clone().multiply(pose(...p)), mixed(TIMBER, SOOT, 0.3)); for (const k of [-0.7, 0.7]) m(0.05, 1.8, 0.42, k, 0.9, 0); for (let i = 0; i < 4; i++) m(1.4, 0.04, 0.42, 0, 0.1 + i * 0.52, 0, 0, 0, i === 2 ? 0.1 : 0); m(1.4, 1.7, 0.02, 0, 0.9, -0.2); if (!over) F.solid(x, z, 0.72, 0.21, r, 0, 1.8, 'wood'); }

/** Sokaklar: barikat, enkaz, devrik direk, tel, ağaç, siper yerleri. */
function buildStreets({ solids, soupAt, heap, scrap, wreck, cover, props, sag, groundY, wire, burn }) {
  const blocks = (x, z, rot, n, high = 1) => { // üst üste temel blokları
    const F = createFrame(soupAt(x, z), solids, x, groundY(x, z), z, rot);
    for (let k = 0; k < high; k++) for (let i = 0; i < n - k; i++) F.box(2.34, 0.58, 0.58, shade(CONCRETE, range(0.55, 0.8)), (i - (n - k - 1) / 2) * 2.4 + jit(0.05), 0.27 + k * 0.6, jit(0.05), 0, jit(0.04), jit(0.015));
    F.solid(0, 0, n * 1.2, 0.31, 0, -0.3, high * 0.6, 'concrete');
  };
  const hedgehog = (x, z) => { const y = groundY(x, z) + 0.52, s = soupAt(x, z), r = rnd() * TAU; for (const [a, b] of [[0.8, 0], [-0.8, 1.1], [0.75, 2.2]]) s.box(0.13, 1.75, 0.13, mixed(RUST, SOOT, 0.6), x, y, z, a, r + b, 0.5 * Math.sin(b + 1)); solids.push({ x, z, hw: 0.36, hd: 0.36, rot: r, y0: y - 0.6, y1: y + 0.55, material: 'metal' }); };

  // Batı yakası
  wreck(tankWreck(0), -22.6, 13.4, 0.52, 3.2, 1.65, 1.75, { half: 2, fire: 0.55 });
  wreck(carWreck(false), -38.6, 21.4, 0.1, 2.1, 0.86, 1.12); wreck(carWreck(true), -54.6, 18.2, 0.5, 2.1, 0.86, 1.4); wreck(carWreck(false), -30.4, 34.2, 2.2, 2.1, 0.86, 1.0, { lift: 1.12, roll: PI });
  wreck(carWreck(false), -34.8, -14.4, 1.2, 2.1, 0.86, 1.12); wreck(busWreck(0), -10.4, 43.4, -0.22, 4.5, 1.25, 2.55, { half: 2 });
  blocks(-31.4, 11.2, 0.95, 2); blocks(-60.6, 24.2, 1.35, 2, 2); blocks(-19.6, 45.2, 1.1, 2);
  for (const [x, z] of [[-28.6, 9.4], [-29.8, 16.6], [-21, 6.2], [-62.6, 18.6], [-64.6, 21]]) hedgehog(x, z);
  heap(-31.2, 1.6, 2.2, 1.2, 0.5, 1.2); heap(-21.4, -9.6, 1.7, 1.1, 1.1, 1.0, { tone: EARTH, chunks: 6 }); heap(-50.4, -20.6, 2.2, 1.1, 0.2, 1.15, { tone: EARTH, chunks: 7 }); heap(-2.4, 17.6, 1.8, 1.1, 0.8, 1.05, { tone: EARTH, chunks: 7 }); heap(-27.6, 37, 1.5, 0.9, 1.0, 1.0); heap(-60.8, 46.4, 2, 1.2, 0.3, 1.25);
  // Doğu yakası
  wreck(carWreck(false, 0.4), 31.2, -20.8, 0.4, 2.1, 0.86, 1.12, { fire: 0.55 }); wreck(carWreck(true), 45.4, -19, 2.9, 2.1, 0.86, 1.4); wreck(carWreck(false), 18.6, -33.4, 1.3, 2.1, 0.86, 1.12); wreck(carWreck(false), 41.4, 12.4, 1.9, 2.1, 0.86, 1.0, { lift: 1.12, roll: PI });
  wreck(carWreck(false), 50.4, 27.4, 0.2, 2.1, 0.86, 1.12); wreck(tankWreck(0), 23.6, -52.4, 1.9, 3.2, 1.65, 1.75, { half: 2 }); wreck(carWreck(true), 60.6, -27, 0.4, 2.1, 0.86, 1.4);
  blocks(12.8, -22.6, 0.9, 2); blocks(37.2, -23.4, 1.4, 2, 2); blocks(35.4, 27.6, 0.5, 1, 2); blocks(20.6, -45.2, 0.2, 1);
  for (const [x, z] of [[10.4, -12.2], [15.4, -16.2], [36.6, -13.6], [28.6, -26.8], [57, -25.4]]) hedgehog(x, z);
  heap(33.4, -6.8, 1.5, 1.0, 0.9, 1.1); heap(28.2, 8.4, 2, 1.1, 0.5, 1.05, { tone: EARTH, chunks: 7 }); heap(46.8, -7.6, 1.6, 1.0, 1.4, 1.2); heap(6.8, -30.2, 2, 1.1, 0.3, 1.1, { tone: EARTH, chunks: 8 }); heap(-14, -44.6, 1.7, 1.0, 0.7, 1.0, { tone: EARTH, chunks: 6 }); heap(39.4, 34.6, 1.7, 1.0, 0.9, 1.1); heap(64, 0.8, 1.3, 2, 0, 1.2); heap(33.6, -56, 2.1, 1.1, 0.3, 1.2);
  for (const [x, z] of [[-36, 14], [-18, 9], [15, -24], [44, 24], [-46, 12], [38, -14], [60, 10], [-15, 37], [30, -34]]) scrap(x, z, 3.4, 2.6, rnd() * 3, 22, 0.4);

  // Varil ateşi: askerler ısınıp gitmiş
  { const x = -47.6, z = 25.6, y = groundY(x, z); soupAt(x, z).add(new THREE.CylinderGeometry(0.3, 0.3, 0.86, 10, 1, true), pose(x, y + 0.42, z), RUST); solids.push({ x, z, hw: 0.28, hd: 0.28, rot: 0, y0: y - 0.2, y1: y + 0.88, material: 'metal', thin: true }); burn(x, y + 1.0, z, 0.42); }

  // Direkler: ayakta, eğik ya da devrik
  const pole = (x, z, h, tilt, dir) => {
    const y = groundY(x, z), dx = Math.cos(dir) * Math.sin(tilt), dz = -Math.sin(dir) * Math.sin(tilt), M = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, Math.cos(tilt), dz))).setPosition(x, y - 0.2, z), soup = soupAt(x, z), v = new THREE.Vector3();
    soup.add(new THREE.CylinderGeometry(0.11, 0.17, h, 7, 1).translate(0, h / 2, 0), M, TIMBER); soup.add(new THREE.BoxGeometry(1.9, 0.12, 0.1).translate(0, h - 0.5, 0.1), M, TIMBER);
    if (tilt < 0.6) solids.push({ x, z, hw: 0.16, hd: 0.16, rot: 0, y0: y - 0.3, y1: y + h * 0.9, material: 'log', thin: true }); else if (tilt > 1.3) solids.push({ x: x + dx * h / 2, z: z + dz * h / 2, hw: h / 2, hd: 0.14, rot: dir, y0: y - 0.2, y1: y + 0.42, material: 'log' });
    return [-0.85, 0, 0.85].map((k) => v.set(k, h - 0.35, 0.1).applyMatrix4(M).toArray());
  };
  for (const line of [[[-64, 15.4, 0.05], [-50.6, 26.4, 0.04], [-37.4, 24.6, 0.24], [-25.4, 17.6, 0.06], [-11, 10.6, 0.08]], [[12.4, -8.6, 0.05], [20.6, -17.2, 1.5], [33.2, -27.6, 0.04], [48.6, -25.6, 0.2], [63.6, -31, 0.05]], [[-31.4, 41.4, 0.06], [-37.6, 35.6, 1.5], [-46.4, 32.6, 0.05]], [[25.6, -30.6, 0.05], [25.2, -42.4, 0.22], [28.6, -55.4, 0.04]], [[47.4, 12.6, 0.06], [36.6, 23.4, 0.05]]]) {
    let last = null;
    for (const [x, z, tilt] of line) { const tips = pole(x, z, range(7.4, 8.4), tilt, tilt > 1 ? [0.35, 2.2][Math.floor(rnd() * 2)] : rnd() * TAU); if (last) tips.forEach((t, k) => { if (rnd() < 0.85) sag(last[k], t, range(0.8, 2.1)); else sag(last[k], [lerp(last[k][0], t[0], 0.4), groundY(t[0], t[2]), lerp(last[k][2], t[2], 0.4)], 0.5); }); last = tips; }
  }
  coil(wire, groundY, [-36.5, 9.6], [-32.4, 13.6], 0.4); coil(wire, groundY, [27, -28.4], [21, -29.6], 0.4); coil(wire, groundY, [47, 32], [52, 37.6], 0.36);

  // Yanık ağaçlar
  for (const [x, z, s] of [[-31, -19.6, 6.5], [-27.4, -27.8, 5.6], [-37.6, -28.4, 7.2], [-66, -5, 6.8], [-64.6, 11, 5.4], [-39.2, 12.4, 6.2], [-51.6, 11.6, 5.2], [-19.4, 18, 6.8], [2.2, 24.8, 5.8], [-26.6, 29.4, 6], [-62, 32, 7], [-37, 46, 5.4], [-15.6, 52.6, 6.8], [4.6, 40, 5.2], [15.6, 6, 6.2], [28.4, 1.6, 7], [34.8, 7.2, 5], [24.8, 18.6, 6.4], [63, 13, 6.6], [47.6, 20.6, 5.4], [64.4, 36.6, 7], [45.6, 45.4, 6.2], [49.6, -12.6, 5.6], [8.6, -42.6, 6.6], [-8, -33.4, 7], [-20.6, -51.6, 6.2], [30, -40.4, 6], [63, -44, 7.2], [11.4, -24.8, 5]]) {
    tree(soupAt(x, z), x, groundY(x, z), z, s, 0.22, s > 6 ? 4 : 3); solids.push({ x, z, hw: s * 0.032, hd: s * 0.032, rot: 0, y0: groundY(x, z) - 0.3, y1: groundY(x, z) + s * 0.4, material: 'log', thin: true });
  }

  for (const [x, z, r, w, h, m] of [
    [-55.4, 13.4, 0.9, 2.1, 1.2, 'sandbag'], [-43.6, 15.4, 1.5, 2.2, 1.2, 'concrete'], [-35.4, 24.4, 0.3, 1.9, 1.15, 'sandbag'], [-24.6, 5.4, 1.2, 2.2, 1.25, 'sandbag'], [-58.4, -13.6, 0.4, 2, 1.1, 'log'], [-62.4, -12.4, 1.4, 1.8, 1.1, 'wood'], [-41.6, -19.4, 0.1, 2.2, 1.1, 'log'], [-28.6, -13.4, 1.7, 2, 1.1, 'sandbag'], [-37.4, -44.4, 0.8, 1.9, 1.1, 'log'],
    [-41.4, 38.4, 0.6, 2, 1.15, 'wood'], [-52, 45, 1.2, 1.8, 1.1, 'concrete'], [-20.4, 52, 0.4, 2.1, 1.15, 'sandbag'], [2.6, 46.6, 1.0, 2, 1.1, 'log'], [-13, 17.8, 0.5, 2.1, 1.1, 'log'], [-62, 40, 1.3, 1.7, 1.1, 'wood'],
    [18, -13.6, 0.6, 2.2, 1.2, 'sandbag'], [26.4, -17.8, 1.3, 2, 1.15, 'concrete'], [42, -25.8, 0.1, 2.2, 1.2, 'metal'], [52, -16.4, 0.9, 1.9, 1.15, 'sandbag'], [10.6, -34.6, 0.7, 2, 1.1, 'log'], [26.6, -47.4, 1.2, 2, 1.15, 'sandbag'], [-6.4, -48.6, 1.9, 1.9, 1.1, 'log'], [13.4, -50.4, 0.3, 1.8, 1.1, 'wood'],
    [37.6, 1.6, 1.2, 2, 1.15, 'metal'], [22.6, 10.4, 0.6, 2, 1.1, 'log'], [31, 19.6, 0.9, 1.9, 1.1, 'log'], [46.6, 29.4, 1.4, 2.1, 1.15, 'sandbag'], [57.4, 32.6, 0.3, 1.8, 1.1, 'concrete'], [61.4, 24, 1.5, 1.9, 1.1, 'wood'], [56.4, 6.2, 0.2, 2.2, 1.15, 'sandbag'], [59.6, -14.8, 1.1, 2, 1.2, 'concrete'], [58.6, -51.6, 0.6, 1.9, 1.1, 'metal'],
    [-35.2, -33.4, 0, 0.5, 6.4, 'trunk'], [-45.4, -37.4, 0, 0.48, 6, 'trunk'], [-8.6, 21.6, 0, 0.5, 6.6, 'trunk'], [-33.6, 51.4, 0, 0.5, 5.8, 'trunk'], [10.6, 1.4, 0, 0.5, 6.2, 'trunk'], [43.4, 37.4, 0, 0.5, 6.2, 'trunk'], [2.4, -34.6, 0, 0.52, 6.8, 'trunk'], [52.8, 38.4, 0, 0.48, 5.6, 'trunk'],
  ]) cover(x, z, r, w, h, m);

  for (const [type, x, z, rot] of [['vehicle', -48.4, 17.6, 0.15], ['vehicle', 9.2, -21.6, 0.75], ['vehicle', 52.6, -26.6, 0.35], ['vehicle', -28.6, 49.4, 1.8], ['vehicle', 45, 8.4, 1.3], ['barrel', -45.2, 19.4, 0], ['barrel', -44.6, 20.2, 0], ['barrel', 5.6, -19.6, 0], ['crate', 6.4, -18.2, 0.3], ['barrel', 56.4, -28.8, 0], ['barrel', -31.4, 49, 0], ['crate', -31, 50.6, 0.5], ['barrel', 42.6, 5.2, 0],
    ['crate', -56.6, 21.4, 0.4], ['crate', 32.6, 32.2, 1], ['barrel', 55.6, 40, 0], ['crate', 17.4, -47, 0.8], ['barrel', -40.6, -13.6, 0]]) props.push({ type, x, z, rot });
}

/** Kaçanların bıraktıkları: az ve ölçülü. Salıncağın asıldığı yeri döndürür. */
function buildTraces({ soupAt, groundY, solids, drape }) {
  const part = (x, z, rot, lift = 0, rx = 0) => { const base = pose(x, groundY(x, z) + lift, z, rx, rot), soup = soupAt(x, z); return (geo, color, ...at) => soup.add(geo, base.clone().multiply(pose(...at)), color); };
  { // devrilmiş çocuk bisikleti
    const p = part(-39.6, 8.6, 0.7, 0.09, PI / 2 - 0.1), red = [0.13, 0.03, 0.025, 0.4], rod = (x0, y0, x1, y1, c = red) => { const l = Math.hypot(x1 - x0, y1 - y0); p(new THREE.CylinderGeometry(0.014, 0.014, l, 5), c, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, -Math.atan2(x1 - x0, y1 - y0)); };
    for (const x of [-0.36, 0.36]) p(new THREE.TorusGeometry(0.2, 0.018, 5, 14), BLACK, x, 0.2, 0);
    rod(-0.36, 0.2, -0.1, 0.24); rod(-0.36, 0.2, -0.14, 0.46); rod(-0.1, 0.24, -0.16, 0.54); rod(-0.14, 0.44, 0.24, 0.5); rod(-0.1, 0.24, 0.24, 0.48); rod(0.36, 0.2, 0.22, 0.62); p(new THREE.BoxGeometry(0.2, 0.05, 0.1), BLACK, -0.16, 0.56, 0); p(new THREE.CylinderGeometry(0.013, 0.013, 0.42, 5), STEEL, 0.21, 0.63, 0, PI / 2);
  }
  const swing = [-43.6, 9.4]; { // salıncak: tek oturağı kalmış
    const [x, z] = swing, y = groundY(x, z), p = part(x, z, 0.35); for (const e of [-1.35, 1.35]) for (const k of [-1, 1]) p(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 6), mixed(RUST, STEEL, 0.4), e, 1.1, k * 0.42, k * 0.37);
    p(new THREE.CylinderGeometry(0.035, 0.035, 2.8, 6), mixed(RUST, STEEL, 0.4), 0, 2.18, 0, 0, 0, PI / 2); p(new THREE.CylinderGeometry(0.011, 0.011, 1.2, 4), STEEL, -0.75, 1.58, 0);
    swing.push(y); for (const e of [-1.35, 1.35]) solids.push({ x: x + e * Math.cos(0.35), z: z - e * Math.sin(0.35), hw: 0.08, hd: 0.45, rot: 0.35, y0: y - 0.2, y1: y + 2.2, material: 'metal', thin: true });
  }
  for (const [x, z, r] of [[-17.2, 7.0, 0.8], [33.8, 24.2, 2.1]]) { // açık valiz, dağılmış giysi
    const p = part(x, z, r), leather = [0.085, 0.045, 0.025, 0.35]; p(new THREE.BoxGeometry(0.7, 0.12, 0.45), leather, 0, 0.06, 0); p(new THREE.BoxGeometry(0.64, 0.012, 0.4), [0.12, 0.11, 0.095, 0], 0, 0.125, 0); p(new THREE.BoxGeometry(0.7, 0.45, 0.08), leather, 0, 0.26, -0.3, -0.42);
    const lump = new THREE.SphereGeometry(0.5, 7, 4, 0, TAU, 0, PI / 2); for (let i = 0; i < 6; i++) p(lump.clone().scale(range(0.3, 0.6), 0.1, range(0.25, 0.4)), pick([[0.13, 0.12, 0.10, 0], [0.05, 0.06, 0.08, 0], [0.12, 0.035, 0.03, 0]]), i < 2 ? jit(0.2) : jit(1.1), i < 2 ? 0.12 : 0.01, i < 2 ? jit(0.1) : jit(0.9), 0, rnd() * 3);
  }
  { const p = part(-9.2, 24.8, 0.4, 0.27); p(new THREE.SphereGeometry(0.07, 7, 5), [0.09, 0.066, 0.045, 0], 0, 0.17, 0); p(new THREE.SphereGeometry(0.09, 7, 5).scale(1, 1.2, 0.9), [0.09, 0.066, 0.045, 0], 0, 0.06, 0); for (const k of [-1, 1]) { p(new THREE.SphereGeometry(0.028, 5, 4), [0.09, 0.066, 0.045, 0], k * 0.05, 0.23, 0); p(new THREE.CylinderGeometry(0.025, 0.03, 0.13, 5), [0.09, 0.066, 0.045, 0], k * 0.05, 0.0, 0.08, PI / 2); } } // sınıfta kalmış oyuncak ayı
  { // avluda unutulmuş çamaşır
    const a = [56.4, 27.6], b = [61, 25.6], h = 1.95, rot = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); for (const [x, z] of [a, b]) { soupAt(x, z).rod(0.05, 2.2, TIMBER, 6, x, groundY(x, z) + 0.95, z, 0, 0, jit(0.06)); solids.push({ x, z, hw: 0.08, hd: 0.08, rot: 0, y0: groundY(x, z) - 0.2, y1: groundY(x, z) + 2, material: 'log', thin: true }); }
    soupAt(...a).box(5, 0.012, 0.012, STEEL, (a[0] + b[0]) / 2, groundY(58.6, 26.6) + h, (a[1] + b[1]) / 2, 0, rot);
    for (const [k, w, l, tone] of [[0.2, 0.8, 1.1, [0.165, 0.16, 0.148]], [0.42, 0.5, 0.65, [0.07, 0.08, 0.095]], [0.62, 0.34, 0.5, [0.14, 0.075, 0.07]]]) { const x = lerp(a[0], b[0], k), z = lerp(a[1], b[1], k); drape(pose(x, groundY(58.6, 26.6) + h, z, 0, rot), w, l, tone); }
  }
  return [swing[0] + 0.62 * Math.cos(0.35), swing[2] + 2.17, swing[1] - 0.62 * Math.sin(0.35), 0.35];
}

/** Alanı kapatan düzensiz halka: panel çit, toprak set, bina cephesi, blok, tel. Görünmez duvar kalmasın diye her parça katıdır. */
function buildBorder(kit) {
  const { solids, soupAt, wire, terrain, groundY, heap, wreck, soots } = kit, loop = [], per = 2 * (X1 - X0 + Z1 - Z0);
  const inset = (s) => 3.6 + 2.1 * Math.sin(s * 0.061 + 1) + 1.1 * Math.sin(s * 0.17 + 2);
  for (let s = 0; s < per; s += 3.05) { const i = inset(s), lx = X1 - X0, lz = Z1 - Z0; let x, z; if (s < lx) { x = X0 + s; z = Z1 - i; } else if (s < lx + lz) { x = X1 - i; z = Z1 - (s - lx); } else if (s < 2 * lx + lz) { x = X1 - (s - lx - lz); z = Z0 + i; } else { x = X0 + i; z = Z0 + (s - 2 * lx - lz); } loop.push([clamp(x, X0 + i, X1 - i), clamp(z, Z0 + i, Z1 - i)]); }
  let kind = 'fence', left = 4;
  loop.forEach(([ax, az], i) => {
    const [bx, bz] = loop[(i + 1) % loop.length], len = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2, rot = Math.atan2(-(bz - az), bx - ax), wet = riverEdge(x, z);
    if (len < 0.3 || wet < -0.3) return;
    if (--left < 0) { kind = pick(['fence', 'fence', 'heap', 'front', 'berm', 'heap'].filter((k) => k !== kind)); left = Math.floor(range(2, 6)); }
    const own = roadEdge(x, z) < 0.6 ? 'blocks' : wet < 6 ? 'berm' : kind, F = createFrame(soupAt(x, z), solids, x, own === 'front' ? 0.2 : terrain(x, z), z, rot);
    if (own === 'fence') {
      const down = rnd() < 0.13, lean = down ? 0 : jit(0.05), tone = mixed(CONCRETE, ASH, rnd() * 0.4);
      if (down) { heap(x, z, len / 2, 0.5, rot, 1.05, { chunks: 9, big: 0.6 }); return; }
      F.box(len - 0.18, 1.9, 0.12, tone, 0, 1.0, 0, lean); F.box(0.2, 2.25, 0.22, shade(tone, 0.85), -len / 2, 1.0, 0, lean); for (const y of [0.45, 1.0, 1.55]) F.box(len - 0.5, 0.2, 0.05, shade(tone, 1.1), 0, y, -0.08, lean); F.box(len, 0.35, 0.3, shade(tone, 0.7), 0, 0, 0);
      F.solid(0, 0, len / 2 + 0.05, 0.12, 0, -0.4, 2, 'concrete');
      if (rnd() < 0.6) coil(wire, () => terrain(x, z) + 1.75, [ax, az], [bx, bz], 0.24);
    } else if (own === 'front') {
      wall(F, [len / 2 + 0.05, 0, -len / 2 - 0.05, 0], { h: 6.4, t: 0.35, out: pick([PLASTER.grey, PLASTER.beige]), top: (p) => 3.6 + 1.9 * Math.sin((ax + az + p) * 0.45) + 0.7 * Math.sin((ax + p) * 1.3), holes: [win(0, 1.3, 0.95, 2.35, pick(['boards', 'dark', 'burnt'])), win(0, 1.3, 3.8, 5.1, 'burnt')], storey: 99, soots, solid: null });
      F.solid(0, 0, len / 2 + 0.05, 0.18, 0, -0.5, 2.8, 'concrete');
    } else if (own === 'blocks') {
      for (let k = 0; k < 2; k++) F.box(len - 0.12 - k * 0.7, 0.58, 0.6, mixed(CONCRETE, ASH, rnd() * 0.5), jit(0.1), 0.28 + k * 0.6, 0, 0, jit(0.05), jit(0.02)); F.solid(0, 0, len / 2 + 0.05, 0.32, 0, -0.4, 1.2, 'concrete');
      coil(wire, () => terrain(x, z) + 1.1, [ax, az], [bx, bz], 0.3);
    } else {
      heap(x, z, len / 2 + 0.15, 0.75, rot, own === 'berm' ? range(0.9, 1.15) : range(1.2, 1.9), own === 'berm' ? { tone: EARTH, chunks: 4, big: 0.4, material: 'sandbag' } : { chunks: 13, big: 0.9 });
      if (own === 'berm') coil(wire, () => groundY(x, z) + 0.9, [ax, az], [bx, bz], 0.36);
    }
  });
  wreck(busWreck(0), -67.4, 24, 1.35, 4.4, 1.25, 2.5, { half: 2 }); wreck(busWreck(0), 21.5, -57.6, 0.2, 4.4, 1.25, 2.5, { half: 2 });
}

/** Küçük saçıntı: taş, ot, kâğıt. */
function buildScatter({ put, terrain, soupAt, groundY }) {
  const free = (x, z) => { for (const key in SITE) if (inSite(SITE[key], x, z) < 0.25) return false; const [u, v] = onBridge(x, z); return !(Math.abs(u) < 15 && Math.abs(v) < 4.4); };
  for (let i = 0; i < 2500; i++) {
    const x = range(X0, X1), z = range(Z0, Z1); if (!free(x, z)) continue;
    const wet = riverEdge(x, z); if (wet < 0.4) continue;
    if (Math.sin(x * 0.4 + z * 0.3) + Math.sin(z * 0.5 - x * 0.23) > -0.3 && roadEdge(x, z) > 0.5 && near(TRENCH, x, z) > 1.6) { const s = range(0.16, 0.5), k = range(0.55, 1.15); put('tuft', x, terrain(x, z) - 0.02, z, s, s, s, jit(0.15), rnd() * TAU, jit(0.15), [0.10 * k, 0.083 * k, 0.047 * k]); }
    else { const s = range(0.05, 0.3), k = range(0.6, 1.4); put('pebble', x, terrain(x, z) + s * 0.1, z, s * range(0.9, 1.6), s * range(0.45, 0.8), s, jit(0.4), rnd() * TAU, jit(0.4), [0.085 * k, 0.082 * k, 0.076 * k]); }
  }
  for (const [px, pz, r] of PITS) for (let i = 0; i < 16; i++) { const a = rnd() * TAU, d = r * (0.75 + 1.1 * rnd() ** 1.6), x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d, s = range(0.08, 0.38); put('pebble', x, terrain(x, z) + s * 0.1, z, s * 1.4, s * 0.7, s, jit(0.4), rnd() * TAU, jit(0.4), [0.07, 0.067, 0.06]); }
  for (let i = 0; i < 420; i++) { // kâğıt ve sac kırığı
    const x = range(X0, X1), z = range(Z0, Z1); if (riverEdge(x, z) < 2 || Math.sin(x * 0.21) + Math.sin(z * 0.27 + 1) < 0) continue;
    soupAt(x, z, true).add(new THREE.PlaneGeometry(range(0.12, 0.3), range(0.1, 0.2)).rotateX(-PI / 2), pose(x, groundY(x, z) + (free(x, z) ? 0.016 : 0.055), z, jit(0.08), rnd() * TAU, jit(0.08)), rnd() < 0.6 ? [0.23, 0.22, 0.195, 0] : mixed(SOOT, RUST, rnd()));
  }
}

/** Her yönde süren kasaba: yıkık bloklar, çatılar, bacalar, demiryolu köprüsü, ağaçlar, dumanlar. */
function buildHorizon(group, kit, uTime) {
  const { flames, smoke } = kit, sectors = kit.horizon = Array.from({ length: 8 }, () => new Soup()), DARK = [0.05, 0.047, 0.043, 0], lie = (x, z) => shapeGround(x, z, 9);
  const at = (x, z) => sectors[Math.floor(((Math.atan2(z, x) / TAU + 1) % 1) * 8)], clear = (x, z, r) => (Math.abs(x) > X1 + r || Math.abs(z) > Z1 + r) && near(RIVER, x, z) > 13 + r && roadEdge(x, z) > r;
  const house = (x, z, w, h, d, ry, block, lit) => {
    const y = lie(x, z), soup = at(x, z), face = pose(x, y, z, 0, ry), on = (geo, color, ...p) => soup.add(geo, face.clone().multiply(pose(...p)), color);
    if (block) { const n = Math.ceil(w / 3), hit = rnd() < 0.65; for (let k = 0; k < n; k++) { const own = h * (hit ? range(0.5, 1) : 1); on(new THREE.BoxGeometry(w / n, own + 3, d), DARK, (k + 0.5) * w / n - w / 2, own / 2 - 1.5, 0); if (hit && rnd() < 0.4) on(new THREE.BoxGeometry(0.4, range(1, 3), d * 0.5), DARK, (k + rnd()) * w / n - w / 2, own + 0.8, jit(2)); } }
    else { on(new THREE.BoxGeometry(w, h + 3, d), DARK, 0, h / 2 - 1.5, 0); const roof = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.4, 0), new THREE.Vector2(0, w * 0.33), new THREE.Vector2(w / 2 + 0.4, 0)]); if (rnd() < 0.7) on(new THREE.ExtrudeGeometry(roof, { depth: d, bevelEnabled: false }), mixed(DARK, BLACK, 0.5), 0, h, -d / 2); else for (let k = 0; k < 4; k++) on(new THREE.BoxGeometry(0.2, w * 0.4, 0.2), BLACK, (k - 1.5) * w / 4, h + w * 0.12, 0, 0, 0, k < 2 ? -0.9 : 0.9); }
    for (const s of [-1, 1]) for (let fy = 1.6; fy < h * 0.72; fy += 2.8) for (let fx = -w / 2 + 1.2; fx < w / 2 - 0.6; fx += 2.1) { const hot = rnd() < lit; if (hot || rnd() < 0.5) on(new THREE.PlaneGeometry(1, 1.35), hot ? [0.02, 0.012, 0.01, 1 + range(0.5, 2)] : BLACK, fx, fy, s * (d / 2 + 0.05), 0, s > 0 ? 0 : PI); }
  };
  let made = 0;
  for (let i = 0; i < 1500 && made < 96; i++) {
    const a = rnd() * TAU, r = range(80, 168), x = Math.cos(a) * r, z = Math.sin(a) * r, block = r > 98 && rnd() < 0.55, w = block ? range(9, 20) : range(6, 9.5), core = 0.5 + 0.5 * Math.sin(a * 3 + 1) * Math.sin(a * 2 + 4);
    if (!clear(x, z, block ? 8 : 5) || kit.taken?.some(([px, pz]) => Math.hypot(px - x, pz - z) < 11)) continue;
    (kit.taken ??= []).push([x, z]); made++;
    house(x, z, w, block ? range(9, 14 + 12 * core) : range(3.2, 5.2), range(7, 10), Math.atan2(-x, -z) + jit(0.7), block, 0.03 + 0.22 * core * (r > 95));
  }
  for (const [x, z, h] of [[-92, -78, 25], [104, 60, 29], [70, -118, 24], [-60, 112, 27]]) { const y = lie(x, z); at(x, z).add(new THREE.CylinderGeometry(1, 1.6, h, 10), pose(x, y + h / 2, z), DARK); }
  for (const [x, z] of [[97, -66], [-112, 12], [6, 104]]) { const y = lie(x, z), s = at(x, z); for (let a = 0; a < 4; a++) s.box(0.35, 15, 0.35, DARK, x + Math.cos(a * PI / 2 + 0.7) * 2.2, y + 7.5, z + Math.sin(a * PI / 2 + 0.7) * 2.2); s.rod(3.2, 4, DARK, 12, x, y + 16.5, z); s.add(new THREE.ConeGeometry(3.4, 1.6, 12), pose(x, y + 19.3, z), DARK); } // su kuleleri
  for (const [x, z, rot, gone] of [[-51, -94, 0.45, 3], [57, 93, -0.5, 1]]) { // nehrin iki ucunda çökmüş demiryolu köprüsü
    const s = at(x, z), c = Math.cos(rot), d = -Math.sin(rot); for (let k = -3; k <= 3; k++) { const px = x + k * 8 * c, pz = z + k * 8 * d; s.box(1.2, 9, 3, DARK, px, 1.5, pz, 0, rot); if (k + 3 === gone || k === 3) continue; s.box(8, 0.9, 3.6, DARK, px + 4 * c, 5.8, pz + 4 * d, 0, rot); for (const e of [-1.7, 1.7]) for (let b = 0; b < 4; b++) s.box(0.22, 3.6, 0.22, DARK, px + (b * 2 + 1) * c - d * e, 7.8, pz + (b * 2 + 1) * d + c * e, 0, rot, b % 2 ? 0.6 : -0.6); s.box(8, 0.3, 0.3, DARK, px + 4 * c, 9.4, pz + 4 * d, 0, rot); }
  }
  for (let i = 0, n = 0; i < 600 && n < 58; i++) { const a = rnd() * TAU, r = range(73, 130), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!clear(x, z, 1.5) || kit.taken.some(([px, pz]) => Math.hypot(px - x, pz - z) < 7)) continue; tree(at(x, z), x, lie(x, z), z, range(5.5, 9.5), 0.22, 3); n++; }
  for (const [x, z, w, h] of [[-88, -40, 5, 7], [-70, -96, 4, 6], [34, -98, 6, 9], [44, -90, 4, 5], [98, -14, 5, 7], [104, 34, 6, 8], [70, 92, 5, 7], [-14, 100, 5, 7], [-84, 72, 6, 8], [-100, 8, 4, 5]]) flames.push([x, lie(x, z) + 1.5, z, w, h, 0.38]);
  for (const [x, z, h] of [[-90, -44, 34], [36, -104, 40], [106, 32, 36], [72, 98, 28], [-88, 76, 38], [-16, 106, 26], [104, -30, 24]]) smoke.push([x, lie(x, z) + 3, z, h * 0.42, h, 0.75]);
}
