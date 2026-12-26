// Asker: ortak iskelet, kodla poz, iki kemikli IK, parçacık tabanlı çöküş.
// Tüm hesap "yerel" uzayda: asker +x'e bakar, sağı +z, ayak noktası orijin. Dünya yönünü mesh.rotation.y verir.
import * as THREE from 'three';
import { Uniform, uniformMaterial, skinTones } from './fabric.js';
import { buildHead, addLenses } from './head.js';
import { buildKit } from './kit.js';
import { FEEDS, Mesher, RIFLES, buildFeed, buildMag, buildRifle, buildRail, buildOptic, buildDrone, noise } from './rifle.js';

// ---- Kemikler (düz hiyerarşi; hepsi mesh'in çocuğu) ----
const BONES = ['pelvis', 'chest', 'neck', 'head',
  'upArmL', 'cutArmL', 'foreL', 'handL', 'upArmR', 'cutArmR', 'foreR', 'handR',
  'thighL', 'cutLegL', 'shankL', 'footL', 'thighR', 'cutLegR', 'shankR', 'footR', 'gun', 'mag', 'oldMag', 'nade', 'bolt', 'back', 'optic', 'backOptic', 'goggles', 'radio', 'drone'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const ARM = [B.upArmL, B.upArmR], LEG = [B.thighL, B.thighR];
const LIMBS = ['armL', 'armR', 'legL', 'legR'];

const Y = { hip: 0.92, waist: 1.07, neck: 1.45, head: 1.64, sh: 1.42, el: 1.13, ha: 0.87, kn: 0.50, an: 0.09 };
const SHZ = 0.185, HPZ = 0.095, L_UP = Y.sh - Y.el, L_FORE = Y.el - Y.ha, L_TH = Y.hip - Y.kn, L_SH = Y.kn - Y.an;
const CUT_ARM = 0.16, CUT_LEG = 0.20; // eklemden kesiğe uzaklık
export const SEAT = 0.71, POUCH = 0.42; // şarjör değişiminde yenisinin yuvaya oturduğu ve eskisinin yeleğe girip yenisinin alındığı an (oran)
const TOE = 0.16, ZB = -0.05; // ZB: silah sağda, gövde hafif solda
const BIND = BONES.map((n) => {
  const z = n.endsWith('L') ? -1 : 1;
  if (n === 'pelvis') return [0, Y.hip, 0];
  if (n === 'chest') return [0, Y.waist, 0];
  if (n === 'neck') return [0, Y.neck, 0];
  if (n === 'head') return [0, Y.head, 0];
  if (n.startsWith('upArm')) return [0, Y.sh, z * SHZ];
  if (n.startsWith('cutArm')) return [0, Y.sh - CUT_ARM, z * SHZ];
  if (n.startsWith('fore')) return [0, Y.el, z * SHZ];
  if (n.startsWith('hand')) return [0, Y.ha, z * SHZ];
  if (n.startsWith('thigh')) return [0, Y.hip, z * HPZ];
  if (n.startsWith('cutLeg')) return [0, Y.hip - CUT_LEG, z * HPZ];
  if (n.startsWith('shank')) return [0, Y.kn, z * HPZ];
  if (n.startsWith('foot')) return [0, Y.an, z * HPZ];
  return [0, 0, 0];
});

// ---- Paylaşılan kaynaklar ----
let material;
const geometries = {};

function getMaterial() {
  if (material) return material;
  const N = 256, map = new Uint8Array(N * N * 4), nrm = new Uint8Array(N * N * 4), H = new Float32Array(N * N);
  const tn = (u, v, f, s) => { // döşenebilir gürültü
    const a = u * f, b = v * f, w = u, q = v;
    return (noise(a + s, b, 0) * (1 - w) + noise(a - f + s, b, 0) * w) * (1 - q)
      + (noise(a + s, b - f, 0) * (1 - w) + noise(a - f + s, b - f, 0) * w) * q;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const fold = 1 - Math.abs(tn(u, v, 5, 3) * 2 - 1);
    H[i] = fold * 5 + tn(u, v, 18, 7) * 1.6 + tn(u, v, 64, 21) * 0.5;
    const blotch = tn(u, v, 4, 11), speck = tn(u, v, 60, 5);
    const c = 0.80 + (blotch > 0.52 ? 0.10 : blotch < 0.44 ? -0.13 : 0) + (speck - 0.5) * 0.16 + (fold - 0.6) * 0.12;
    map.set([c * 252, c * 250, c * 243, 255].map((k) => Math.min(255, Math.max(0, k))), i * 4);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const h = (a, b) => H[((b + N) % N) * N + ((a + N) % N)];
    const dx = (h(x - 1, y) - h(x + 1, y)) * 0.9, dy = (h(x, y - 1) - h(x, y + 1)) * 0.9, l = Math.hypot(dx, dy, 1);
    nrm.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (0.5 / l + 0.5) * 255, 255], (y * N + x) * 4);
  }
  const tex = (data) => {
    const t = new THREE.DataTexture(data, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  };
  material = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex(map), normalMap: tex(nrm), roughness: 0.96, metalness: 0 });
  material.normalScale.set(0.75, 0.75);
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a > 1.0 ? 0.12 : roughness * vColor.a; totalEmissiveRadiance += vColor.rgb * max(0.0, vColor.a - 1.0);');
  };
  return material;
}

// Cephe pusunun içinde kumaşın koyu tonu ve kaskın üst ışığı ayrı kalsın.
// Aynı derinlik testi ve sis kullanılır, kapalı bir silüet görünmez.
let fieldMaterial;
function distantUniform() {
  if (fieldMaterial) return fieldMaterial;
  const base = getMaterial();
  fieldMaterial = base.clone();
  fieldMaterial.onBeforeCompile = (s) => {
    base.onBeforeCompile(s);
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `
      float distanceFade = smoothstep(6., 21., length(vViewPosition));
      float shoulder = smoothstep(0.32, 0.94, normal.y);
      vec3 cloth = gl_FragColor.rgb * 0.52 + vec3(.115,.102,.079) * shoulder;
      #include <fog_fragment>
      gl_FragColor.rgb = mix(gl_FragColor.rgb, cloth, distanceFade * .79);
    `);
  };
  return fieldMaterial;
}

const LOOK = {
  player: { cloth: '#51524a', pants: '#494941', gear: '#34362f', pouch: '#3f4138', pack: '#413d33', boot: '#231d18', glove: '#25241f', skin: '#5f4a3d', helmet: '#444740', scarf: '#5a5448' },
  enemy: { cloth: '#4a4138', pants: '#35343a', gear: '#2b241d', pouch: '#3b3226', pack: '#3a3329', boot: '#1b1816', glove: '#2b2723', skin: '#26272a', helmet: '#33383c', scarf: '#312e2d' },
};
// Dost: oyuncunun birliği, çantasız; açık atkı ve kol bandı gece de seçilir
LOOK.ally = { ...LOOK.player, cloth: '#4b4c43', pants: '#454439', scarf: '#756e57', helmet: '#4b4a39', skin: '#5a463a', band: '#8f8870' };
const BACK_X = { player: -0.375, ally: -0.165, enemy: -0.15 }; // sırttaki silahın yaslandığı yüzey
const MUD = new THREE.Color('#3a2f22');
const FLESH = '#3d0f0c', CLOT = '#1c0706', BONE = '#8d8068';

// Köşeler taraf başına tektir: gövde ve bütün silahlar (elde ve sırtta). Asker yalnız kullandığı parçaların dizinini çizer.
function getBody(side, look) {
  if (!look && geometries[side]) return geometries[side];
  // Düşman en yakın 12 m'de, dost 7 m'de görünür: ucuz geometri yeter
  const m = look ? new Uniform() : new Mesher({ player: 1, ally: 0.75, enemy: 0.6 }[side]);
  const c = look ? {
    ...LOOK.player, cloth:'#fff', pants:'#f4f4ef', skin:skinTones[look.skin],
    helmet:look.cover==='plain'?'#515444':'#fff',
    glove:{black:'#272725',sand:'#998362',off:skinTones[look.skin]}[look.gloves],
    gear:{olive:'#474a36',sand:'#8b7550',black:'#232626',off:'#424338'}[look.vest],
    pouch:{olive:'#5e5c45',sand:'#a18c65',black:'#393b39',off:'#575841'}[look.vest],
    pack:'#575743',
  } : LOOK[side];
  const hero = side === 'player', pl = side !== 'enemy';
  const parts = {}, part = (name, build) => { const a = m.idx.length; build(); parts[name] = m.idx.slice(a); };
  // Dizden aşağısı çamur
  const mud = look ? undefined : (p, col) => { const k = THREE.MathUtils.clamp((0.62 - p.y) * 1.5 + noise(p.x * 18, p.y * 18, p.z * 18) * 0.5 - 0.25, 0, 0.8); col.lerp(MUD, k); };
  const chest = { bone: B.chest }, pel = { bone: B.pelvis };

  // Kesik: yırtık, kan emmiş kumaş ve et. Takılıyken karşı parçanın içinde gizli kalır.
  const cuts = [], gore = (...a) => cuts.push(a);
  const buildGore = (bone, y, z, r, d, nub) => {
    m.loft({
      bones: [bone], color: CLOT, rough: 0.42, n: 8, jag: 0.03, capA: false, capB: false, wr: 0.25,
      rings: [[y - 0.03 * d, 0, z, r * 0.95, r * 0.95], [y + 0.012 * d, 0, z, r * 0.93, r * 0.93, 0, '#26110d'], [y + 0.045 * d, 0, z, r * 0.8, r * 0.8]],
    });
    m.loft({
      bones: [bone], color: FLESH, rough: 0.34, n: 8, jag: 0.012, capA: false, wr: 0.3,
      rings: [[y - 0.03 * d, 0, z, r * 0.88, r * 0.88], [y + 0.008 * d, 0, z, r * 0.78, r * 0.78], [y + 0.018 * d, 0.004, z, r * 0.5, r * 0.5, 0, CLOT], [y + 0.01 * d, 0, z, r * 0.2, r * 0.2]],
    });
    if (nub) m.loft({ bones: [bone], color: BONE, rough: 0.6, n: 5, jag: 0.014, rings: [[y - 0.02 * d, 0.006, z, 0.013, 0.012], [y + 0.034 * d, 0.006, z, 0.011, 0.012, 0, '#5e3f33']] });
  };

  // --- Gövde ---
  const fat = pl ? 1 : 1.07;
  m.loft({
    bones: [B.pelvis, B.chest], color: c.cloth, surface:1, n: 14, wr: 0.07,
    rings: [[0.80, 0, 0, 0.05, 0.09, 0, c.pants], [0.84, 0, 0, 0.10, 0.15, 0, c.pants], [0.90, -0.012, 0, 0.128, 0.172, 0, c.pants], [0.95, -0.012, 0, 0.125 * fat, 0.17, 0],
      [1.02, -0.004, 0, 0.117 * fat, 0.158, 0.25], [1.08, 0, 0, 0.116 * fat, 0.155, 0.6], [1.16, 0.003, 0, 0.122 * fat, 0.162, 0.92], [1.28, 0.003, 0, 0.13 * fat, 0.178, 1],
      [1.37, 0, 0, 0.118 * fat, 0.185, 1], [1.43, -0.004, 0, 0.092, 0.15, 1], [1.47, 0, 0, 0.068, 0.09, 1]],
  });
  m.loft({ bones: [B.chest, B.neck], color: c.scarf, n: 12, wr: 0.22, rings: [[1.43, 0.0, 0, 0.08, 0.095, 0], [1.46, 0.004, 0, 0.092, 0.098, 0.2], [1.495, 0.01, 0, 0.082, 0.084, 0.6], [1.515, 0.008, 0, 0.055, 0.06, 0.8]] });
  if (c.band) m.loft({ bones: [B.chest, B.neck], color: c.scarf, n: 12, wr: 0.3, rings: [[1.415, 0.02, 0, 0.09, 0.10, 0], [1.45, 0.012, 0, 0.108, 0.108, 0.1], [1.50, 0.014, 0, 0.10, 0.10, 0.5], [1.535, 0.012, 0, 0.075, 0.078, 0.7]] });
  m.loft({ bones: [B.neck], color: pl ? c.skin : c.scarf, n: 9, rings: [[1.44, 0, 0, 0.05, 0.05], [1.50, 0, 0, 0.054, 0.054], [1.565, 0.004, 0, 0.052, 0.052]], capB: false });
  gore(B.neck, 1.55, 0, 0.05, 1, true);

  // --- Kafa ---
  if (look) buildHead(m, B.head, c, look);
  else {
    const skin = { bone: B.head, color: c.skin, rough: pl ? 0.68 : 1 };
    m.loft({
      ...skin, n: 14,
      rings: [[1.525, 0.03, 0, 0.035, 0.04], [1.54, 0.024, 0, 0.066, 0.054], [1.57, 0.014, 0, 0.083, 0.067], [1.61, 0.006, 0, 0.092, 0.074], [1.65, 0.002, 0, 0.096, 0.077], [1.70, 0, 0, 0.094, 0.076]],
      tint: pl ? (p, col) => { if (p.x > 0.02 && p.y < 1.59) col.multiplyScalar(0.62); if (p.y > 1.625 && p.y < 1.66 && p.x > 0.05) col.multiplyScalar(0.55); col.lerp(MUD, clamp(noise(p.x * 30, p.y * 30, p.z * 30) * 1.3 - 0.35, 0, 0.75)); } : undefined,
    });
    m.prism([[0.088, 1.632], [0.118, 1.60], [0.112, 1.592], [0.085, 1.592]], 0, 0.013, { ...skin, bevel: 0.005 });
  }
  gore(B.head, 1.54, 0, 0.046, -1, false);
  // Kulak üstü kesik miğfer
  const shell = () => {
    m.loft({
      bone: B.head, color: c.helmet, rough: 0.8, n: 14,
      rings: [[1.672, -0.004, 0, 0.10, 0.085], [1.655, -0.006, 0, 0.126, 0.106], [1.672, -0.006, 0, 0.131, 0.110], [1.71, -0.006, 0, 0.128, 0.106], [1.75, -0.008, 0, 0.112, 0.092], [1.785, -0.01, 0, 0.076, 0.063], [1.80, -0.01, 0, 0.03, 0.025]],
      warp: (p) => { if (p.y < 1.69) p.y += p.x < 0 ? p.x * 0.38 : p.x * 0.12; }, capA: false,
    });
    for (const z of [-1, 1]) m.prism([[0.0, 1.60], [0.012, 1.60], [0.062, 1.535], [0.05, 1.53]], z * 0.068, 0.004, { bone: B.head, color: c.gear });
  };
  const headset = () => {
    for (const z of [-1, 1]) m.loft({ axis: 'z', bone: B.head, color: '#25271f', rough: 0.7, n: 10, rings: [[z * 0.066, -0.006, 1.618, 0.034, 0.042], [z * 0.10, -0.006, 1.618, 0.036, 0.044], [z * 0.108, -0.006, 1.618, 0.026, 0.034]] });
  };
  if (hero && !look) { // gece görüş yuvası, kulaklık
    shell(); headset();
    m.box(0.128, 1.722, 0, 0.012, 0.02, 0.02, { bone: B.head, color: '#1e2020', rough: 0.55 });
    m.box(0.155, 1.735, 0, 0.022, 0.012, 0.028, { bone: B.head, color: '#1e2020', rough: 0.5 });
    m.box(-0.135, 1.70, 0, 0.014, 0.022, 0.03, { bone: B.head, color: c.gear });
  } else if (!pl) {
    // Yuvarlak, dar kenarlı eski çelik miğfer; yüz tamamen örtülü, koruyucu gözlük
    m.loft({
      bone: B.head, color: c.helmet, rough: 0.62, n: 14,
      rings: [[1.68, 0, 0, 0.10, 0.085], [1.655, 0.004, 0, 0.146, 0.126], [1.664, 0.003, 0, 0.144, 0.124], [1.678, 0, 0, 0.127, 0.110], [1.715, 0, 0, 0.125, 0.107], [1.76, -0.002, 0, 0.108, 0.093], [1.795, -0.004, 0, 0.07, 0.06], [1.81, -0.004, 0, 0.02, 0.018]],
      warp: (p) => { if (p.y < 1.70) p.y += p.x * 0.1 - 0.006; }, capA: false,
    });
    m.loft({ bones: [B.head, B.neck], color: c.cloth, surface:1, n: 10, wr: 0.16, capB: false, rings: [[1.66, -0.012, 0, 0.104, 0.09], [1.60, -0.02, 0, 0.105, 0.094], [1.54, -0.018, 0, 0.098, 0.092, 0.2], [1.505, -0.008, 0, 0.082, 0.082, 0.5]], warp: (p) => { if (p.x > 0.045) p.x = 0.045 + (p.x - 0.045) * 0.2; } });
    m.loft({ axis: 'x', bone: B.head, color: '#17191a', rough: 0.25, n: 10, sq: 3, rings: [[0.055, 1.632, 0, 0.026, 0.07], [0.10, 1.632, 0, 0.024, 0.058], [0.108, 1.632, 0, 0.016, 0.048]] });
  }

  // --- Teçhizat ---
  m.loft({ bones: [B.pelvis], color: c.gear, n: 14, rough: 0.8, capA: false, capB: false, rings: [[0.955, -0.01, 0, 0.13 * fat, 0.175], [0.96, -0.01, 0, 0.139 * fat, 0.184], [0.995, -0.008, 0, 0.137 * fat, 0.18], [1.0, -0.008, 0, 0.12 * fat, 0.165]] });
  m.box(-0.10, 0.955, 0.15, 0.045, 0.055, 0.03, { ...pel, color: c.pouch });
  m.box(-0.10, 0.955, -0.15, 0.045, 0.055, 0.03, { ...pel, color: c.pouch });
  if (pl) {
    if (look?.vest !== 'off') m.loft({ bones: [B.pelvis, B.chest], color: c.gear, n: 14, sq: 3, wr: 0.03, capA: false, rings: [[1.055, 0, 0, 0.125, 0.16, 0.7], [1.065, 0, 0, 0.148, 0.176, 0.75], [1.18, 0.004, 0, 0.152, 0.182, 1], [1.32, 0.002, 0, 0.152, 0.175, 1], [1.39, -0.002, 0, 0.135, 0.145, 1], [1.445, -0.006, 0, 0.10, 0.118, 1], [1.475, -0.006, 0, 0.07, 0.095, 1]] });
    if (look) buildKit(m, B, c, look);
    else {
      for (const z of [-0.088, 0, 0.088]) { // şarjör cepleri
        m.box(0.172, 1.135, z, 0.026, 0.075, 0.039, { ...chest, color: c.pouch });
        m.box(0.176, 1.205, z, 0.029, 0.02, 0.041, { ...chest, color: c.gear });
      }
      m.box(0.155, 1.315, -0.02, 0.014, 0.038, 0.07, { ...chest, color: c.pouch });
      m.box(0.02, 1.13, 0.19, 0.05, 0.06, 0.022, { ...chest, color: c.pouch });
      if (hero) {
        m.box(-0.04, 1.30, -0.185, 0.026, 0.065, 0.02, { ...chest, color: '#20221e', rough: 0.6 });
        m.loft({ bone: B.chest, color: '#17181a', n: 5, rough: 0.6, rings: [[1.36, -0.05, -0.185, 0.005, 0.005], [1.70, -0.075, -0.19, 0.0025, 0.0025]] });
      }
    }
    if (hero && look?.pack !== 'off') {
      // Sırt çantası
      m.loft({ bone: B.chest, color: c.pack, n: 14, sq: 3.4, wr: 0.09, rings: [[1.05, -0.21, 0, 0.055, 0.12], [1.07, -0.225, 0, 0.085, 0.142], [1.20, -0.235, 0, 0.10, 0.15], [1.36, -0.23, 0, 0.095, 0.146], [1.45, -0.215, 0, 0.082, 0.13], [1.485, -0.205, 0, 0.05, 0.10]] });
      m.loft({ bone: B.chest, color: c.pouch, n: 12, sq: 3.4, wr: 0.08, rings: [[1.085, -0.335, 0, 0.022, 0.085], [1.10, -0.337, 0, 0.034, 0.10], [1.23, -0.337, 0, 0.036, 0.10], [1.27, -0.33, 0, 0.02, 0.09]] });
      m.loft({ axis: 'z', bone: B.chest, color: '#4a4634', n: 10, wr: 0.1, rings: [[-0.19, -0.21, 1.005, 0.05, 0.05], [-0.18, -0.21, 1.005, 0.058, 0.058], [0.18, -0.21, 1.005, 0.058, 0.058], [0.19, -0.21, 1.005, 0.05, 0.05]] });
      if (!look) for (const z of [-0.10, 0.10]) {
        m.prism([[-0.31, 1.435], [-0.20, 1.482], [-0.03, 1.482], [0.09, 1.445], [0.155, 1.33], [0.146, 1.325], [0.08, 1.43], [-0.03, 1.465], [-0.20, 1.465], [-0.31, 1.42]], z, 0.02, { ...chest, color: c.gear });
        m.box(-0.335, 1.18, z * 0.75, 0.04, 0.10, 0.008, { ...chest, color: c.gear });
      }
    }
  } else {
    // Uzun kaban eteği: bacaklarla birlikte açılır
    m.loft({
      color: c.cloth, surface:1, n: 14, wr: 0.1, capA: false, capB: false,
      rings: [[1.0, -0.006, 0, 0.128, 0.172], [0.93, -0.008, 0, 0.146, 0.19], [0.84, -0.008, 0, 0.164, 0.206], [0.74, -0.01, 0, 0.18, 0.226], [0.66, -0.012, 0, 0.19, 0.236], [0.665, -0.012, 0, 0.178, 0.224], [0.80, -0.01, 0, 0.14, 0.186]],
      skin: (p) => [B.pelvis, p.z < 0 ? B.thighL : B.thighR, THREE.MathUtils.clamp((0.93 - p.y) * 3.2, 0, 0.78) * Math.min(1, Math.abs(p.z) * 14 + 0.25)], tint: mud,
    });
    for (const z of [-0.09, 0.09]) m.prism([[-0.108, 1.0], [-0.116, 1.36], [-0.06, 1.462], [0.05, 1.462], [0.124, 1.36], [0.118, 1.0], [0.10, 1.0], [0.10, 1.35], [0.04, 1.44], [-0.05, 1.44], [-0.10, 1.35], [-0.10, 1.0]], z, 0.018, { ...chest, color: c.gear });
    m.box(0.155, 1.08, 0.075, 0.026, 0.05, 0.055, { ...chest, color: c.pouch });
    m.box(0.155, 1.08, -0.075, 0.026, 0.05, 0.055, { ...chest, color: c.pouch });
    // Bel arkasında matara ve azık torbası
    m.loft({ bone: B.pelvis, color: '#2c2f2c', rough: 0.6, n: 10, rings: [[0.84, -0.17, 0.09, 0.03, 0.045], [0.86, -0.175, 0.09, 0.044, 0.062], [0.95, -0.175, 0.09, 0.044, 0.062], [0.985, -0.17, 0.09, 0.02, 0.022]] });
    m.loft({ bone: B.pelvis, color: c.pack, wr: 0.12, sq: 3, n: 12, rings: [[0.79, -0.165, -0.06, 0.03, 0.08], [0.81, -0.17, -0.06, 0.05, 0.095], [0.93, -0.165, -0.06, 0.045, 0.09], [0.96, -0.155, -0.06, 0.02, 0.07]] });
  }

  // --- Kollar ve bacaklar ---
  for (let s = 0; s < 2; s++) {
    const z = s ? SHZ : -SHZ, sg = s ? 1 : -1, a = ARM[s], k = pl ? 1 : 1.1, yc = Y.sh - CUT_ARM;
    m.loft({ bones: [a], color: c.cloth, surface:1, n: 10, wr: 0.1, capB: false, rings: [[1.485, 0, z - sg * 0.02, 0.025, 0.03], [1.465, 0, z - sg * 0.01, 0.055, 0.052], [1.42, 0, z, 0.069 * k, 0.064 * k], [1.36, 0, z, 0.066 * k, 0.061 * k], [1.30, 0, z, 0.059 * k, 0.056 * k], [yc - 0.001, 0, z, 0.056 * k, 0.053 * k]] });
    m.loft({
      bones: [a + 1, a + 2], color: c.cloth, surface:1, n: 10, wr: 0.15, capA: false,
      rings: [[yc, 0, z, 0.056 * k, 0.053 * k, 0], [1.21, 0, z, 0.054 * k, 0.052 * k, 0], [1.17, 0, z, 0.053 * k, 0.051 * k, 0.15], [1.145, 0, z, 0.054 * k, 0.051 * k, 0.38], [1.12, 0, z, 0.054 * k, 0.050 * k, 0.65], [1.09, 0, z, 0.052 * k, 0.049 * k, 0.9], [1.04, 0, z, 0.049 * k, 0.047 * k, 1], [0.96, 0, z, 0.042 * k, 0.041 * k, 1], [0.905, 0, z, 0.038 * k, 0.037 * k, 1], [0.895, 0, z, 0.033, 0.032, 1]],
    });
    gore(a, yc, z, 0.05 * k, -1, true); gore(a + 1, yc, z, 0.05 * k, 1, true);
    if (pl) m.loft({ axis: 'x', bones: [a + 1, a + 2], color: c.gear, n: 8, rings: [[-0.035, 1.125, z, 0.055, 0.046, 0.5], [-0.058, 1.125, z, 0.05, 0.04, 0.5], [-0.068, 1.125, z, 0.026, 0.022, 0.5]] });
    if (c.band) m.loft({ bones: [a], color: c.band, n: 12, wr: 0.05, capA: false, capB: false, rings: [[1.375, 0, z, 0.064, 0.060], [1.37, 0, z, 0.071, 0.067], [1.31, 0, z, 0.067, 0.063], [1.305, 0, z, 0.058, 0.055]] });
    // Eldivenli yumruk: avuç, kıvrık parmaklar, başparmak
    const g = { bone: a + 3, color: c.glove, rough: 0.9 };
    m.loft({ ...g, n: 8, rings: [[0.905, 0, z, 0.031, 0.030], [0.89, 0, z, 0.034, 0.032], [0.865, 0, z, 0.03, 0.027], [0.835, 0.002, z, 0.040, 0.025], [0.80, 0.003, z, 0.042, 0.025], [0.785, 0.003, z, 0.034, 0.02]] });
    if (!hero) m.box(0.001, 0.795, z - sg * 0.02, 0.04, 0.022, 0.026, g);
    else for (let f = 0; f < 4; f++) {
      const fx = 0.032 - f * 0.0205;
      if (look) {
        const y = .784 + Math.abs(1-f)*.003;
        const finger = new THREE.CatmullRomCurve3([[.014,.813],[.012,y+.007],[0,y],[-.029,y+.003],[-.039,y+.02]]
          .map(([dz,py])=>new THREE.Vector3(fx,py,z+sg*dz)));
        m.add(new THREE.TubeGeometry(finger,8,.0101,7),g);
      } else {
        m.box(fx, 0.79, z, 0.0092, 0.017, 0.024, { ...g, bevel: 0 });
        m.box(fx, 0.795, z - sg * 0.034, 0.0088, 0.021, 0.0125, { ...g, bevel: 0 });
      }
    }
    m.box(0.046, 0.825, z - sg * 0.018, 0.011, 0.026, 0.012, g);

    const h = s ? HPZ : -HPZ, l = LEG[s], yk = Y.hip - CUT_LEG;
    m.loft({ bones: [l], color: c.pants, surface:1, tint: mud, n: 11, wr: 0.08, capB: false, rings: [[0.995, -0.01, h, 0.04, 0.04], [0.97, -0.01, h, 0.085, 0.072], [0.92, -0.01, h, 0.106, 0.09], [0.84, -0.004, h, 0.102, 0.091], [0.77, 0, h, 0.093, 0.085], [yk - 0.001, 0.001, h, 0.087, 0.08]] });
    m.loft({
      bones: [l + 1, l + 2], color: c.pants, surface:1, tint: mud, n: 11, wr: 0.13, capA: false,
      rings: [[yk, 0.001, h, 0.087, 0.08, 0], [0.65, 0.002, h, 0.08, 0.075, 0], [0.59, 0.003, h, 0.073, 0.07, 0.08], [0.55, 0.004, h, 0.07, 0.068, 0.25], [0.515, 0.005, h, 0.069, 0.066, 0.45], [0.48, 0.002, h, 0.067, 0.064, 0.7], [0.44, -0.004, h, 0.068, 0.063, 0.92], [0.38, -0.012, h, 0.07, 0.062, 1], [0.31, -0.012, h, 0.069, 0.061, 1], [0.265, -0.008, h, 0.066, 0.06, 1], [0.245, -0.004, h, 0.052, 0.048, 1]],
    });
    gore(l, yk, h, 0.077, -1, true); gore(l + 1, yk, h, 0.077, 1, true);
    if ((pl || s === 1) && look?.knees !== 'off') { // diz yastığı
      const kp = { axis: 'x', bones: [l + 1, l + 2], color: c.gear, tint: mud, rough: 0.8 };
      m.loft({ ...kp, n: 9, sq: 2.6, rings: [[0.045, 0.50, h, 0.085, 0.066, 0.6], [0.076, 0.50, h, 0.078, 0.058, 0.6], [0.095, 0.503, h, 0.055, 0.042, 0.6], [0.101, 0.505, h, 0.028, 0.024, 0.6]] });
      m.loft({ bones: [l + 2], color: c.gear, n: 10, capA: false, capB: false, rings: [[0.425, -0.004, h, 0.066, 0.063], [0.43, -0.004, h, 0.073, 0.068], [0.45, -0.004, h, 0.073, 0.068], [0.455, -0.004, h, 0.066, 0.063]] });
    }
    if (pl) m.box(0.01, 0.80, h + sg * 0.095, 0.05, 0.055, 0.02, { bone: l, color: c.pouch });
    // Bot: konç, taban, burun
    const bt = { color: c.boot, tint: mud, rough: 0.72 };
    m.loft({ ...bt, bones: [l + 2, l + 3], n: 10, capA: false, rings: [[0.275, -0.004, h, 0.05, 0.047, 0], [0.20, -0.006, h, 0.051, 0.046, 0], [0.14, -0.006, h, 0.05, 0.043, 0.25], [0.10, -0.002, h, 0.053, 0.043, 0.75], [0.05, 0, h, 0.058, 0.043, 1]] });
    m.loft({ ...bt, axis: 'x', bones: [l + 3], n: 8, sq: 2.4, rings: [[-0.085, 0.052, h, 0.026, 0.026], [-0.072, 0.052, h, 0.044, 0.038], [0, 0.062, h, 0.052, 0.043], [0.05, 0.058, h, 0.046, 0.045], [0.105, 0.047, h, 0.036, 0.049], [0.155, 0.043, h, 0.031, 0.044], [0.185, 0.037, h, 0.018, 0.026]] });
    m.prism([[-0.09, 0], [-0.02, 0], [-0.012, 0.009], [0.02, 0.009], [0.03, 0], [0.165, 0], [0.196, 0.012], [0.19, 0.026], [-0.092, 0.026]], h, 0.047, { ...bt, bone: l + 3, color: '#121110' });
  }
  if (look) {
    const end = m.idx.length;
    if (look.glasses !== 'none') addLenses(m,B.head);
    const geometry = m.build();
    geometry.addGroup(0,end,0);
    if (end < m.idx.length) geometry.addGroup(end,m.idx.length-end,1);
    return geometry;
  }
  part('grenade', () => m.loft({ bone: B.nade, color: '#2f3328', rough: 0.6, n: 8, rings: [[-0.035, 0, 0, 0.015, 0.015], [-0.02, 0, 0, 0.028, 0.028], [0.015, 0, 0, 0.028, 0.028], [0.03, 0, 0, 0.012, 0.012], [0.05, 0, 0, 0.010, 0.010]] }));
  parts.body = m.idx.slice();
  if (hero) { // FPV takımı: çantada asılı dronlar; elde/yerde dron, gözlük ve kumanda
    for (const [i, [y, z]] of [[1.345, 0.13], [1.12, -0.135]].entries()) part('pack' + i, () => {
      buildDrone(m, B.chest, new THREE.Matrix4().set(0, -1, 0, -0.385, 1, 0, 0, y, 0, 0, 1, z, 0, 0, 0, 1));
      m.box(-0.455, y, z, 0.002, 0.075, 0.009, { ...chest, color: c.gear });
    });
    part('fpv', () => {
      buildDrone(m, B.drone);
      const G = { bone: B.goggles, color: '#1b1d1e', rough: 0.55 };
      m.loft({ ...G, axis: 'x', n: 14, sq: 3.6, rings: [[-0.035, 0, 0, 0.040, 0.074], [0.0, 0, 0, 0.046, 0.086], [0.045, 0.002, 0, 0.046, 0.086], [0.058, 0.002, 0, 0.036, 0.076]] });
      m.box(0.059, 0.004, 0, 0.003, 0.022, 0.055, { ...G, color: '#0c0d0e', rough: 0.2 });
      for (const z of [-0.06, 0.06]) m.loft({ ...G, n: 6, rings: [[0.04, 0.02, z, 0.004, 0.004], [0.085, 0.015, z, 0.004, 0.004], [0.086, 0.015, z, 0.010, 0.010], [0.104, 0.014, z, 0.010, 0.010]] }); // antenler
      // Lastik miğferin dışından dolanır: arkadan gözlüğün takılı olduğu görülür
      m.loft({ ...G, color: '#5d5a4c', rough: 0.95, n: 18, capA: false, capB: false, rings: [[0.028, -0.108, 0, 0.134, 0.113], [0.028, -0.108, 0, 0.142, 0.121], [0.060, -0.108, 0, 0.140, 0.119], [0.060, -0.108, 0, 0.132, 0.111]], warp: (p) => { p.y -= (p.x + 0.108) * 0.3; } });
      const K = { bone: B.radio, color: '#23262a', rough: 0.6 };
      m.loft({ ...K, n: 14, sq: 3.4, rings: [[-0.018, 0, 0, 0.045, 0.080], [-0.010, 0, 0, 0.058, 0.094], [0.012, 0, 0, 0.056, 0.092], [0.018, 0, 0, 0.048, 0.084]] });
      m.box(-0.024, 0.019, 0, 0.018, 0.002, 0.035, { ...K, color: '#0d1112', rough: 0.2 });
      for (const z of [-0.05, 0.05]) m.loft({ ...K, color: '#8a8d8c', rough: 0.35, n: 6, rings: [[0.016, 0.012, z, 0.004, 0.004], [0.036, 0.012, z, 0.004, 0.004], [0.037, 0.012, z, 0.008, 0.008], [0.042, 0.012, z, 0.008, 0.008]] });
      m.box(0.085, 0.012, 0, 0.035, 0.004, 0.018, K); // yassı anten
    });
  }
  part('cut', () => { for (const a of cuts) buildGore(...a); }); // yalnızca uzvu kopmuş askerde çizilir
  if (side === 'ally') {
    // Tohuma göre baş: örtülü miğfer, bere ya da yün başlık + kulaklık. Hepsinde açık kol bandı ve kalın atkı
    const hd = { bone: B.head, wr: 0.1 };
    part('style0', () => {
      shell();
      m.loft({ ...hd, color: '#6b6349', n: 14, wr: 0, capA: false, capB: false, rings: [[1.69, -0.006, 0, 0.131, 0.109], [1.692, -0.006, 0, 0.135, 0.113], [1.712, -0.006, 0, 0.134, 0.112], [1.714, -0.006, 0, 0.129, 0.107]] }); // lastik kuşak
      for (let i = 0; i < 13; i++) { // örtüye takılı bez şeritleri
        const a = i * 2.4, h = 1.725 + (i % 4) * 0.018, k = 0.122 - (i % 4) * 0.014;
        m.box(Math.cos(a) * k, h, Math.sin(a) * k * 0.84, 0.014, 0.022, 0.012, { ...hd, color: i % 2 ? '#5e5a41' : '#3c3d30' });
      }
    });
    part('style1', () => {
      m.loft({ ...hd, color: '#2e3330', n: 14, rings: [[1.665, 0, 0, 0.094, 0.077], [1.668, 0, 0, 0.103, 0.086], [1.69, 0, 0, 0.104, 0.087], [1.70, -0.004, 0.012, 0.122, 0.108], [1.725, -0.008, 0.022, 0.124, 0.112], [1.75, -0.006, 0.014, 0.09, 0.08], [1.757, -0.004, 0.01, 0.03, 0.03]],
        warp: (p) => { p.y -= Math.max(0, p.z - 0.05) * 0.75; if (p.y < 1.70) p.y += p.x * 0.14; } });
    });
    part('style2', () => {
      m.loft({ ...hd, color: '#3b3a33', n: 14, rings: [[1.632, -0.004, 0, 0.099, 0.082], [1.638, -0.004, 0, 0.108, 0.091], [1.67, -0.004, 0, 0.108, 0.091], [1.675, -0.004, 0, 0.102, 0.086], [1.72, -0.006, 0, 0.098, 0.082], [1.755, -0.01, 0, 0.072, 0.06], [1.772, -0.012, 0, 0.026, 0.022]],
        warp: (p) => { if (p.y < 1.69) p.y += p.x * 0.2; } });
      headset();
    });
    part('kit', () => { // yan torba ve kazma küreği
      m.loft({ bone: B.pelvis, color: '#4f4a38', wr: 0.1, sq: 3.2, n: 12, rings: [[0.74, -0.03, -0.20, 0.07, 0.025], [0.755, -0.03, -0.205, 0.09, 0.042], [0.90, -0.03, -0.205, 0.088, 0.042], [0.925, -0.03, -0.20, 0.07, 0.025]] });
    });
  }
  // Her silah: eldeki hâli, sırttaki hâli ve sırttakinin şarjörü/roketi. Bağlar silahı sarar.
  for (const k of Object.keys(RIFLES)) {
    const w = RIFLES[k];
    part('hand-' + k, () => buildRifle(m, k, B.gun, [B.oldMag], B.bolt));
    part('mag-' + k, () => buildMag(m, k, B.mag));
    if (hero && FEEDS[k]?.hole) part('clear-' + k, () => buildMag(m, k, B.mag, true));
    for (const [where, bone] of [['hand', B.gun], ['back', B.back]]) {
      part(`${where}-${k}-rail`, () => buildRail(m, k, bone));
    }
    const at = [{ bone: B.back, at: w.mag }];
    part('back-' + k, () => {
      buildRifle(m, k, B.back, w.loaded && k !== 'launcher' ? at : []);
      for (const x of w.ties) m.box(x, -0.004, 0, 0.009, k === 'launcher' ? 0.05 : 0.036, w.flat + 0.004, { bone: B.back, color: '#2a2822', rough: 0.9 });
    });
  }
  part('optic-reddot', () => buildOptic(m, B.optic));
  part('backOptic-reddot', () => buildOptic(m, B.backOptic));
  { // sırttaki roket ayrı: atılmışsa çizilmez. Kurucuda roket en son eklenir.
    const a = m.idx.length; buildRifle(m, 'launcher', B.back, []);
    const len = m.idx.length - a, b = m.idx.length; buildRifle(m, 'launcher', B.back, [{ bone: B.back, at: RIFLES.launcher.mag }]);
    parts.rocket = m.idx.slice(b + len);
  }
  return (geometries[side] = { parts, attributes: m.build().attributes });
}

// Oyuncunun şarjörünün içi ve yeleğindeki yedekler. Yerler kemiğe göre: [x, y, z]; turn şarjörü yeleğe çevirir.
const feeds = {}, panes = {};
const FRONT = [0.186, 0.158]; // yelekte, dış ve iç sıra
const CELLS = FRONT.flatMap((x) => [0, -0.085, 0.085].map((z) => [x, 0, z]));
const STOW = {
  m416: { bone: B.chest, at: CELLS, y: 0.2, turn: [0, -Math.PI / 2, 0] },
  aug: { bone: B.chest, at: CELLS, y: 0.2, turn: [0, -Math.PI / 2, 0] },
  sniper: { bone: B.chest, at: CELLS, y: 0.2, turn: [0, -Math.PI / 2, 0] },
  mg: { bone: B.pelvis, at: [[0, 0, -0.215], [-0.13, 0, -0.17], [-0.13, 0, 0.17]], y: 0.06, turn: [0, 0, 0] },
  shotgun: { bone: B.chest, at: Array.from({ length: 32 }, (_, i) => [0.205, -(i >> 3) * 0.036, ((i % 8) - 3.5) * 0.024]), y: 0.15, turn: [0, 0, Math.PI / 2], scale: 0.55 },
  launcher: { bone: B.chest, at: [[-0.2, 0, 0.225], [-0.2, 0, -0.225], [-0.31, 0, -0.225]], y: 0, turn: [0, 0, Math.PI / 2] },
};
function getFeed(kind) {
  if (feeds[kind]) return feeds[kind];
  const m = new Mesher();
  buildMag(m, kind, 0);
  const spare = m.build(), { pane } = FEEDS[kind];
  if (pane) panes[kind] = new THREE.MeshStandardMaterial({ color: pane, transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.15 });
  return (feeds[kind] = { ...buildFeed(kind), spare });
}

const composed = {};
function getGeometry(side, names) {
  const id = side + names.join();
  if (composed[id]) return composed[id];
  const { parts, attributes } = getBody(side), g = new THREE.BufferGeometry();
  for (const k in attributes) g.setAttribute(k, attributes[k]);
  g.setIndex(names.flatMap((n) => parts[n] ?? []));
  return (composed[id] = g);
}

// ---- Duruşlar ----
// hx,hy kalça · pp,sp,nk,hd leğen/göğüs/boyun/baş eğimi (öne +) · yaw · hz başın silaha yatması
// f?x,f?p ayak x ve burun aşağı açısı · bx,by dipçiğin omza göre yeri · ga,gr silah açısı ve yatışı
// aw nişan ağırlığı · lw yere yapışık duruş · cw sürünme ağırlığı
// gy silahın sola dönüşü · gz silahın yana kayması · lz üst gövdenin yana yatması (yalnız serbest hareket duruşları)
const POSES = {
  crouch: { hx: -0.24, hy: 0.415, pp: 0.40, sp: 0.55, nk: 0.50, hd: 0.12, yaw: 0.36, hz: 0.0, fLx: 0.10, fLp: 0, fRx: -0.54, fRp: 1.05, sz: 0.05, bx: 0.06, by: -0.25, ga: 0.80, gr: 0, aw: 0, lw: 0, cw: 0 },
  crouchAim: { hx: -0.34, hy: 0.42, pp: 0.22, sp: 0.36, nk: 0.60, hd: 0.10, yaw: 0.50, hz: 0.06, fLx: 0.0, fLp: 0, fRx: -0.64, fRp: 1.05, sz: 0.05, bx: 0.075, by: 0.055, ga: 0, gr: 0, aw: 1, lw: 0, cw: 0 },
  blind: { hx: 0.0, hy: 0.47, pp: 0.30, sp: 0.42, nk: 1.15, hd: 0.75, yaw: 0.62, hz: -0.03, fLx: 0.32, fLp: 0, fRx: -0.30, fRp: 1.0, sz: 0.05, bx: -0.02, by: 0.42, ga: -0.05, gr: 0, aw: 0.6, lw: 0, cw: 0 },
  aim: { hx: -0.05, hy: 0.862, pp: 0.08, sp: 0.24, nk: 0.60, hd: 0.10, yaw: 0.52, hz: 0.06, fLx: 0.21, fLp: 0, fRx: -0.26, fRp: 0.12, sz: 0.05, bx: 0.075, by: 0.055, ga: 0, gr: 0, aw: 1, lw: 0, cw: 0 },
  run: { hx: -0.02, hy: 0.845, pp: 0.20, sp: 0.36, nk: 0.36, hd: 0.10, yaw: 0.26, hz: 0, fLx: 0.15, fLp: 0, fRx: -0.25, fRp: 0.3, sz: 0, bx: 0.05, by: -0.17, ga: -0.12, gr: 0.15, gy: 0.55, aw: 0, lw: 0, cw: 0 },
  prone: { hx: -0.58, hy: 0.145, pp: 1.47, sp: 1.27, nk: 0.55, hd: 0.10, yaw: 0.42, hz: 0.06, fLx: -1.36, fLp: 2.65, fRx: -1.33, fRp: 2.75, sz: 0.13, bx: 0.05, by: 0.05, ga: 0.0, gr: 0, aw: 1, lw: 1, cw: 0 },
  crawl: { hx: -0.45, hy: 0.15, pp: 1.50, sp: 1.32, nk: 0.85, hd: 0.45, yaw: 0, hz: 0, fLx: -1.22, fLp: 2.7, fRx: -1.24, fRp: 2.8, sz: 0.07, bx: 0.3, by: -0.1, ga: 0.04, gr: 1.35, aw: 0, lw: 1, cw: 1 },
  walk: { hx: -0.02, hy: 0.87, pp: 0.14, sp: 0.24, nk: 0.38, hd: 0.08, yaw: 0.52, hz: 0, fLx: 0.13, fLp: 0, fRx: -0.17, fRp: 0.06, sz: 0.035, bx: 0.18, by: -0.13, ga: -0.50, gr: 0, aw: 0, lw: 0, cw: 0, gy: 0.54, gz: -0.03 },
  hang: { hx: 0, hy: 0.93, pp: 0.02, sp: 0.10, nk: 0.42, hd: 0.22, yaw: 0.30, hz: 0, fLx: 0.20, fLp: 0.55, fRx: 0.04, fRp: 0.85, sz: 0.04, bx: 0.14, by: -0.30, ga: -0.95, gr: 0, aw: 0, lw: 0, cw: 0, gy: 0.4 },
  lean: { hx: 0, hy: 0.875, pp: 0.05, sp: 0.09, nk: 0.18, hd: 0.06, yaw: 0.10, hz: 0, fLx: 0.13, fLp: 0, fRx: -0.10, fRp: 0, sz: 0.04, bx: 0.15, by: -0.42, ga: 1.30, gr: 0, aw: 0, lw: 0, cw: 0, gz: -0.10, lz: 0.10 },
};
// Yüksek siperin köşesinden kör ateş: gövde o yana döner, iki kol silahı yandan uzatır
const SIDE = {
  [-1]: { ...POSES.lean, hx: -0.05, yaw: -0.90, nk: 0.24, hd: 0.14, bx: -0.33, by: -0.10, ga: -0.02, aw: 0.6, gz: -0.38, lz: -0.10 },
  1: { ...POSES.lean, hx: -0.05, yaw: 1.15, nk: 0.24, hd: 0.14, bx: -0.05, by: -0.10, ga: -0.02, aw: 0.6, gz: 0.36, lz: 0.10 },
};
for (const p of [...Object.values(POSES), ...Object.values(SIDE)]) for (const k of ['gy', 'gz', 'lz']) p[k] ??= 0;
const KEYS = Object.keys(POSES.aim);
const SPEED = { walk: 7.5, lean: 8, crouch: 8.5, crouchAim: 8.5, blind: 8, aim: 10, run: 6.5, prone: 5.5, crawl: 6, hang: 5 }; // yay açısal hızı: ağır gövde

// ---- Parçacıklar ----
const N = { waist: 0, hipL: 1, hipR: 2, shL: 3, shR: 4, head: 5, elL: 6, elR: 7, haL: 8, haR: 9, knL: 10, knR: 11, anL: 12, anR: 13, toL: 14, toR: 15, cAL: 16, cAR: 17, cLL: 18, cLR: 19, butt: 20, muz: 21, magp: 22 };
const NP = 23;
const RAD = [0.11, 0.105, 0.105, 0.10, 0.10, 0.13, 0.05, 0.05, 0.04, 0.04, 0.07, 0.07, 0.06, 0.06, 0.045, 0.045, 0.055, 0.055, 0.08, 0.08, 0.03, 0.02, 0.02];
const PARTS = { armL: [N.cAL, N.elL, N.haL], armR: [N.cAR, N.elR, N.haR], legL: [N.cLL, N.knL, N.anL, N.toL], legR: [N.cLR, N.knR, N.anR, N.toR], head: [N.head] };
const REST = [[0, Y.waist, 0], [0, Y.hip, -HPZ], [0, Y.hip, HPZ], [0, Y.sh, -SHZ], [0, Y.sh, SHZ], [0, Y.head, 0]].map((a) => new THREE.Vector3(...a));

// [i, j, en az, en çok, bunlar kopuksa kapalı, yalnız bu kopuksa açık]
const LINKS = [];
{
  const d = (i, j) => REST[i].distanceTo(REST[j]);
  const rigid = (i, j) => LINKS.push([i, j, d(i, j), d(i, j)]);
  for (const [i, j] of [[0, 1], [0, 2], [1, 2], [0, 3], [0, 4], [3, 4]]) rigid(i, j);
  for (const [i, j] of [[1, 3], [2, 4]]) LINKS.push([i, j, 0.43, 0.53]);
  for (const [i, j] of [[1, 4], [2, 3]]) LINKS.push([i, j, 0.45, 0.62]);
  LINKS.push([3, 5, 0.24, 0.31, ['head']], [4, 5, 0.24, 0.31, ['head']], [0, 5, 0.46, 0.575, ['head']]);
  for (let s = 0; s < 2; s++) {
    const A = LIMBS[s], G = LIMBS[2 + s];
    LINKS.push([3 + s, 6 + s, L_UP, L_UP, [A]], [6 + s, 8 + s, L_FORE, L_FORE], [3 + s, 8 + s, 0.2, 0.54, [A]]);
    LINKS.push([16 + s, 6 + s, L_UP - CUT_ARM, L_UP - CUT_ARM, null, A], [16 + s, 8 + s, 0.2, 0.37, null, A]);
    LINKS.push([1 + s, 10 + s, L_TH, L_TH, [G]], [10 + s, 12 + s, L_SH, L_SH], [1 + s, 12 + s, 0.34, 0.822, [G]]);
    LINKS.push([18 + s, 10 + s, L_TH - CUT_LEG, L_TH - CUT_LEG, null, G], [18 + s, 12 + s, 0.3, 0.622, null, G]);
    LINKS.push([12 + s, 14 + s, TOE, TOE], [10 + s, 14 + s, 0.40, 0.55], [3 + s, 10 + s, 0.5, 9, [G]], [4 - s, 10 + s, 0.5, 9, [G]], [3 + s, 12 + s, 0.62, 9, [G]], [5, 10 + s, 0.55, 9, [G, 'head']]);
    LINKS.push([0, 6 + s, 0.2, 9, [A]], [0, 8 + s, 0.17, 9, [A]]);
  }
  LINKS.push([10, 11, 0.14, 0.8, ['legL', 'legR']], [12, 13, 0.12, 1.2, ['legL', 'legR']]);
}

// ---- Geçiciler ----
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _d = V(), _e = V(), _x = V(), _y = V(), _z = V(), _t = V(), _hit = V(), _bp = V(), _bd = V();
const H = V(), W = V(), NK = V(), cR = V(), cF = V(), cU = V(), pR = V(), pU = V(), pF = V(), wristT = V(), handDir = V(), _k = V(), _kd = V();
// Şarjöre bakış, başa göre: göz [ileri, yukarı, yana] (ASIDE: beslemesi silahta kalan pompalı ve RPG'de), şarjörün ortası ve üstünün göze yatması (radyan)
const EYE = [0.16, 0.06, 0.40], ASIDE = [-0.12, 0.12, 0.42], SHOW = [0.40, -0.22, 0.10], TIP = 0.45;
const HT = [V(), V()], HD = [V(), V()];
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _eu = new THREE.Euler();
const LOW = new Set(['crouch', 'crouchAim', 'blind']); // bu durumlarda dron hareketi sürer
const FACES = new Set(['aim', 'crouchAim', 'blind', 'prone']); // aimAt gövdeyi de döndürür
const Zp = new THREE.Vector3(0, 0, 1), Xp = new THREE.Vector3(1, 0, 0), ONE = new THREE.Vector3(1, 1, 1), IDQ = new THREE.Quaternion();
const { clamp, lerp } = THREE.MathUtils;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const frac = (x) => x - Math.floor(x);

// İki kemikli IK: orta eklemi yazar, erişilemeyen hedefi kısaltır. pole = büküm yönü.
function ik(A, T, l1, l2, pole, mid) {
  _d.subVectors(T, A);
  let len = _d.length();
  const max = (l1 + l2) * 0.997, min = 0.55 * l1;
  _d.multiplyScalar(1 / (len || 1));
  if (len > max || len < min) { len = clamp(len, min, max); T.copy(A).addScaledVector(_d, len); }
  _e.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  const u = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  mid.copy(A).addScaledVector(_d, u).addScaledVector(_e, Math.sqrt(Math.max(0, l1 * l1 - u * u)));
}

// Doğru parçasının (o + t·d) kapsüle giriş oranı; değmiyorsa 2
function capsule(o, d, A, C, r) {
  _x.subVectors(C, A); _y.subVectors(o, A);
  const bb = _x.lengthSq(), k0 = bb ? clamp(_y.dot(_x) / bb, 0, 1) : 0;
  if (_z.copy(_y).addScaledVector(_x, -k0).lengthSq() <= r * r) return 0;
  const dd = d.lengthSq();
  if (!dd) return 2;
  let best = 2;
  if (bb > 1e-8) {
    const bd = _x.dot(d), bo = _x.dot(_y), a = bb * dd - bd * bd, b = bb * _y.dot(d) - bo * bd, c = bb * _y.lengthSq() - bo * bo - r * r * bb, h = b * b - a * c;
    if (a > 1e-10 && h >= 0) { const t = (-b - Math.sqrt(h)) / a, y = bo + t * bd; if (t >= 0 && t <= 1 && y >= 0 && y <= bb) best = t; }
  }
  for (const q of [A, C]) {
    _z.subVectors(o, q);
    const b = _z.dot(d), h = b * b - dd * (_z.lengthSq() - r * r);
    if (h >= 0) { const t = (-b - Math.sqrt(h)) / dd; if (t >= 0 && t < best && t <= 1) best = t; }
  }
  return best;
}

/** groundY(x, z) isteğe bağlı: verilirse ayaklar, ceset ve kopan parçalar eğime oturur. */
// Gövde tek oyuncuya ait. Paylaşılan silah tamponlarını her denemede yeniden üretme.
function outfit(look, skeleton) {
  const materials = [uniformMaterial(getMaterial(),look)];
  if (look.glasses !== 'none') {
    const [color,opacity] = {clear:[0xa3c9d1,.24],yellow:[0xf1aa19,.64],black:[0x111619,.95]}[look.glasses];
    materials.push(new THREE.MeshStandardMaterial({color, opacity, transparent:true, depthWrite:false, roughness:.12, side:THREE.DoubleSide}));
  }
  const body = new THREE.SkinnedMesh(getBody('player',look), materials);
  body.bind(skeleton,new THREE.Matrix4());
  body.castShadow = body.receiveShadow = true;
  body.name = 'uniform';
  return body;
}

export function removeOutfit(body) {
  body.removeFromParent();
  body.geometry.dispose();
  for (const mat of body.material) mat.dispose();
}

function createRig() {
  const rig = BONES.map((name,i) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.fromArray(BIND[i]);
    return bone;
  });
  return new THREE.Skeleton(rig,BIND.map(([x,y,z])=>new THREE.Matrix4().makeTranslation(-x,-y,-z)));
}

export function previewOutfit(look) {
  const skeleton = createRig(), rig = skeleton.bones;
  // Önizleme pozu silahsızdır. Düz iskelette alt kemikleri de eklem çevresinde döndür.
  function bend(start,count,rx,rz) {
    const pivot = rig[start].position.clone();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,0,rz));
    for (const b of rig.slice(start,start+count)) {
      b.quaternion.premultiply(q);
      b.position.sub(pivot).applyQuaternion(q).add(pivot);
    }
  }
  for (const [i,start] of ARM.entries()) {
    const s = i ? 1 : -1;
    bend(start,4,-s*.2,-.13);
    bend(start+2,2,s*.085,.28);
    bend(LEG[i],4,-s*.062,s*.072);
    rig[LEG[i]+3].rotation.set(0,-s*.14,0);
  }
  rig[B.head].rotation.y=-.09;
  const body = outfit(look,skeleton);
  body.add(...rig);
  return body;
}

export function createSoldier({ appearance = null, side = 'player', seed = 1, groundY = null } = {}) {
  if (side !== 'player') appearance = null;
  let weapon = side === 'enemy' ? 'ak' : 'm416', R = RIFLES[weapon], back = null, backSpent = false, optic = R.seat ? 'reddot' : null, backOptic = null;
  let drones = 0, taken = false, flown = false, kitOn = false; // taken: çantadan çıktı · flown: havada
  let rs = (seed * 9301 + 49297) >>> 0;
  const rnd = () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296);
  rnd(); rnd();

  const severed = new Set(), group = new THREE.Group();
  const mesh = new THREE.SkinnedMesh(undefined, side === 'enemy' ? distantUniform() : getMaterial());
  let rounds = null, spares = 0, stock = null; // yalnız setAmmo çağrılan askerde: silahtaki mermi, yelekteki yedek ve çizimleri
  const style = side === 'ally' ? ['style' + (seed % 3), ...((seed >> 1) % 2 ? ['kit'] : [])] : [];
  const dress = () => { // eldeki, sırttaki silah ya da kopuk uzuv değişince
    const sight = (at, gun, o) => (o ? [`${at}-${gun}-rail`, (at === 'hand' ? 'optic-' : 'backOptic-') + o] : []);
    const names = [appearance ? 'grenade' : 'body', ...style, 'hand-' + weapon, (rounds !== null && FEEDS[weapon].hole ? 'clear-' : 'mag-') + weapon, ...sight('hand', weapon, optic)];
    if (back) names.push('back-' + back, ...sight('back', back, backOptic));
    if (back === 'launcher' && !backSpent) names.push('rocket');
    if (drones && !taken) names.push('pack0'); // sağ üstteki alınır, sol alttaki kalır
    if (drones > 1) names.push('pack1');
    if (kitOn) names.push('fpv');
    if (severed.size) names.push('cut');
    mesh.geometry = getGeometry(side, names);
    if (rounds !== null) showAmmo();
  };
  /** Silahtaki fişekler, takipçi ve yelekteki yedekler. */
  function showAmmo() {
    const spec = FEEDS[weapon], feed = getFeed(weapon);
    if (stock?.kind !== weapon) {
      const { bone, at, y, turn, scale = 1 } = STOW[weapon], well = bones[spec.onGun ? B.gun : B.mag];
      const put = (o, parent) => { o.frustumCulled = false; parent.add(o); return o; };
      const many = (geometry, places, parent, q, k = 1) => {
        const o = put(new THREE.InstancedMesh(geometry, getMaterial(), places.length), parent);
        places.forEach((p, i) => o.setMatrixAt(i, _m.compose(_a.fromArray(p), q, _b.setScalar(k))));
        return o;
      };
      dropStock();
      stock = { kind: weapon, vest: many(feed.spare, at.map(([x, h, z]) => [x, y + h, z]), bones[bone], _q.setFromEuler(_eu.set(...turn, 'XYZ')), scale) };
      if (feed.round) stock.rounds = many(feed.round, Array.from({ length: spec.n }, (_, i) => spec.at(i)), well, IDQ);
      if (feed.follower) stock.follower = put(new THREE.Mesh(feed.follower, getMaterial()), well);
      if (feed.pane) stock.pane = put(new THREE.Mesh(feed.pane, panes[weapon]), well);
    }
    if (stock.rounds) stock.rounds.count = rounds;
    if (stock.follower) stock.follower.position.fromArray(spec.at(rounds));
    stock.vest.count = Math.min(spares, STOW[weapon].at.length);
  }
  function dropStock() {
    if (!stock) return;
    for (const k of ['vest', 'rounds', 'follower', 'pane']) stock[k]?.removeFromParent();
    stock.vest.dispose(); stock.rounds?.dispose(); stock = null;
  }
  dress();
  mesh.castShadow = mesh.receiveShadow = true;
  const poles = [V(), V(), V(), V()]; // büküm yönünün yumuşatılmış hali
  const skeleton = createRig(), bones = skeleton.bones;
  mesh.add(...bones);
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 2.6);
  group.add(mesh);
  let body;
  const fit = () => {
    if (body) removeOutfit(body);
    body = outfit(appearance,skeleton);
    body.boundingSphere = mesh.boundingSphere;
    mesh.add(body);
  };
  if (appearance) fit();
  for (const n of ['oldMag', 'nade', 'goggles', 'radio', 'drone']) bones[B[n]].scale.setScalar(1e-4);

  const P = Array.from({ length: NP }, V), Vel = Array.from({ length: NP }, V), Old = Array.from({ length: NP }, V);
  const free = new Uint8Array(NP);
  const cur = { ...POSES.crouch }, vel = Object.fromEntries(KEYS.map((k) => [k, 0]));
  const gunP = V(); // modül düzeyinde olmaz: muzzle() başka askerin silahını döndürür
  const last = V(), aimPoint = V(), refs = { armL: V(), armR: V(), legL: V(), legR: V() };
  const rel = { head: new THREE.Quaternion(), 0: new THREE.Quaternion(), 1: new THREE.Quaternion() };
  const headQ = new THREE.Quaternion(), gunQ = new THREE.Quaternion(), handQ = [new THREE.Quaternion(), new THREE.Quaternion()];
  const magQ = new THREE.Quaternion(); // incelenen şarjör
  const lean = (rnd() - 0.5) * 0.08, tempo = 0.92 + rnd() * 0.16; // asker başına küçük duruş farkı
  const bleeding = [];
  let goW = 0, runW = 0, leanSide = 0, legYaw = 0, backW = 0, backing = false, planted = false;
  const feet = [0, 1].map(() => ({ x: 0, z: 0, ex: 0, ez: 0, step: 0 })); // basılan yer, döngüden sapma, yerleşme adımı
  let head = side === 'enemy' ? -Math.PI / 2 : Math.PI / 2, headV = 0, face = head, cs = Math.cos(head), sn = Math.sin(head), lastC = cs, lastS = sn;
  const air = { risers: 0, spread: 0, tuck: 0, legs: [0, 0], side: 0, pull: [0, 0] }; // havadaki uzuvlar: 'hang'
  let heldAside = 0, carry = 0, backOff = 0;
  const hold = [0, 0], holdAt = [V(), V()]; // el bir tutamaktan ötekine sıçramasın
  // FPV: kw takımın ağırlığı, du çıkarma ve dl gözlük+kumanda bölümünün ilerleyişi (0..1)
  let pilot = false, kw = 0, du = 0, dl = 0, gog = 0, park = 0, bend = 0, fallV = 0;
  let guard = 0, guardTime = 0;
  let act = null, au = 0, actDur = 1, actW = 0, flX = 0, flXV = 0, flZ = 0, flZV = 0;
  let first = true, hasAim = false, gunHeld = true, gunFree = false, asleep = false, still = 0, deadFor = 0;
  let time = rnd() * 50, phase = rnd(), speed = 0, side_ = 0, dirX = 1, dirZ = 0, breath = rnd() * 6, tired = 0.15, aim = 0, aimV = 0;
  let look = 0, ck = 0, kept = false, next = null; // look: istenen inceleme (0..1), ck: elin oradaki payı · kept: eski şarjör yeleğe döner · next: takılacak şarjörün mermisi
  let kickX = 0, kickV = 0, kickA = 0, kickAV = 0, rl = -1, rlDur = 1, rlW = 0, magState = 0, jolt = 0, headRoll = 0;
  const old = { on: false, p: V(), v: V(), a: 0, w: 0 };

  const gnd = (x, z = 0) => (groundY ? groundY(group.position.x + x * cs + z * sn, group.position.z - x * sn + z * cs) - group.position.y : 0);
  const rotW = (p, out) => out.set(p.x * cs + p.z * sn, p.y, p.z * cs - p.x * sn);
  const rotL = (p, out) => out.set(p.x * cs - (p.z || 0) * sn, p.y, p.x * sn + (p.z || 0) * cs);
  const toWorld = (p, out) => rotW(p, out).add(group.position);
  const heading = () => { const h = head + group.rotation.y; cs = Math.cos(h); sn = Math.sin(h); mesh.rotation.y = head; };
  const gunPt = (a, out) => out.set(a[0], a[1], a[2]).applyQuaternion(gunQ).add(gunP);
  const setBone = (i, pos, q) => { bones[i].position.copy(pos); bones[i].quaternion.copy(q); };
  // y ekseni up, z ekseni ref'e en yakın olan çerçeve
  const frame = (up, ref, out) => {
    _y.copy(up).normalize();
    _z.copy(ref).addScaledVector(_y, -ref.dot(_y));
    if (_z.lengthSq() < 1e-5) _z.copy(Xp).addScaledVector(_y, -_y.x);
    _z.normalize(); _x.crossVectors(_y, _z);
    return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  };

  // Kök-uç doğrultusu hızla dönerken diz/dirsek savrulmasın: büküm yönünü yumuşat
  function easePole(i, root, tip, dt) {
    _d.subVectors(tip, root).normalize();
    _a.addScaledVector(_d, -_a.dot(_d)).normalize();
    if (!first) { poles[i].lerp(_a, 1 - Math.exp(-16 * dt)); _a.copy(poles[i]).normalize(); }
    poles[i].copy(_a);
  }

  function pose(dt) {
    stepKit(dt);
    ck = rl < 0 ? look : ck * Math.exp(-9 * dt); // R incelemeyi kesince el oradan yeleğe gider
    guardTime -= dt;
    guard += ((guardTime > 0 ? 1 : 0) - guard) * (1 - Math.exp(-(guardTime > 0 ? 28 : 11) * dt));
    const st = busy() ? POSES.crouch : self.state === 'blind' && leanSide ? SIDE[leanSide] : POSES[self.state], w0 = SPEED[self.state], pw = kw * smooth(0.6, 0.95, dl);
    for (const k of KEYS) {
      let goal = st[k];
      if (k === 'sp') goal += lean;
      if (k === 'lz' && self.state === 'lean') goal = 0.05 - goal * (leanSide || 1); // siper bakılan ucun ters yanında; 0.05 gövdenin duruştaki sola kaymasını giderir
      if (!gunHeld && k === 'aw') goal = 0;
      // Kafa ve silah gövdenin arkasından gelir
      // Kalkarken önce kalça yükselir, ayak sonra altına girer (diz savrulmaz)
      const w = k === 'nk' || k === 'hd' ? w0 * 0.8 : k === 'by' || k === 'ga' ? w0 * 1.15 : k === 'fLx' || k === 'fRx' ? w0 * lerp(1, 0.3, cur.lw) : k === 'hy' && goal > cur.hy ? w0 * 1.2 : w0;
      const x = cur[k] - goal, tmp = (vel[k] + w * x) * dt, e = Math.exp(-w * dt);
      vel[k] = (vel[k] - w * tmp) * e; cur[k] = goal + (x + tmp) * e;
    }
    const v = Math.hypot(speed, side_), up = 1 - cur.lw, blend = 1 - Math.exp(-7 * dt);
    goW += (smooth(0.05, 0.9, v) - goW) * blend; runW += (smooth(1.2, 3.2, v) - runW) * blend;
    if (v > 0.1) { const k = 1 - Math.exp(-14 * dt); dirX += (speed / v - dirX) * k; dirZ += (side_ / v - dirZ) * k; }
    const go = goW * up, run = runW * up, low = smooth(0.62, 0.45, cur.hy) * up, stoop = go * low * smooth(0.6, 1.4, v), jog = run * smooth(2.4, 3.6, v); // jog: uçuş evreli gerçek koşu; run yürüyüşte de kısmen açıktır
    // Leğen ve ayaklar yola döner; belin dönemeyeceği yöne geri adım atılır
    const along = Math.atan2(dirZ, dirX), fwd = Math.cos(along - 0.2);
    if (Math.abs(fwd) > 0.2) backing = fwd < 0;
    { const a = along + (backing ? Math.PI : 0), k = 1 - Math.exp(-9 * dt); legYaw += (clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.8, 1.1) - legYaw) * k; backW += (+backing - backW) * k; }
    const turnL = legYaw * go, cL = Math.cos(turnL), sL = Math.sin(turnL);
    tired = clamp(tired + dt * (run * 0.16 - 0.035), 0.12, 1);
    breath += dt * lerp(1.5, 4.6, tired);
    const br = Math.sin(breath), brA = lerp(0.35, 1, tired);

    // Yürüyüş döngüsü yolun kendisiyle ilerler: ayak kaymaz
    const cyc = lerp(lerp(lerp(0.95, 1.95, clamp(v / 3.4, 0, 1)), 0.8 + 0.5 * v, jog), 0.62, cur.lw) * lerp(1, 0.8, Math.max(cur.aw, low) * up); // nişanda ve çömelik kısa adım
    phase += (v * dt / tempo) / cyc + (cur.cw > 0.5 && v < 0.08 ? dt * 0.12 : 0);
    const crawlA = cur.cw * lerp(0.35, 1, smooth(0.02, 0.2, v));
    const bob = Math.cos(phase * Math.PI * 4 + lerp(0.6, 1.3, jog)), sway = Math.sin(phase * Math.PI * 2);
    const twist = Math.cos(phase * Math.PI * 2 + 0.4); // sol ayak en öndeyken 1: leğen onunla, omuzlar tersine döner
    const slope = groundY ? Math.atan2(gnd(0.4) - gnd(-1), 1.4) * cur.lw : 0;

    // Nişan açısı
    let want = 0;
    if (hasAim) {
      const dx = Math.hypot(aimPoint.x - group.position.x, aimPoint.z - group.position.z) - P[N.shR].x, dy = aimPoint.y - group.position.y - P[N.shR].y - cur.by;
      want = clamp(Math.atan2(dy, Math.max(0.5, dx)), lerp(-0.6, -0.12, cur.lw), lerp(0.85, 0.38, cur.lw));
    } else want = slope;
    { const x = aim - want, t = (aimV + 13 * x) * dt, e = Math.exp(-13 * dt); aimV = (aimV - 13 * t) * e; aim = want + (x + t) * e; }
    const ang = aim * cur.aw;

    // Geri tepme yayları
    kickV += (-520 * kickX - 34 * kickV) * dt; kickX += kickV * dt;
    kickAV += (-300 * kickA - 25 * kickAV) * dt; kickA += kickAV * dt;
    jolt *= Math.exp(-14 * dt);
    flXV += (-150 * flX - 17 * flXV) * dt; flX += flXV * dt; flZV += (-150 * flZ - 17 * flZV) * dt; flZ += flZV * dt;
    actW += ((act ? 1 : 0) - actW) * (1 - Math.exp(-10 * dt));

    // Omurga
    const pp = cur.pp + go * 0.05 + stoop * 0.2 - slope + crawlA * 0.03 * sway, sp = cur.sp + stoop * 0.3 + .34 * guard - ang * 0.35 + 0.014 * br * brA + run * 0.05 * bob - kickX * 1.1 - slope - flX * 0.5 + (act === 'tq' ? 0.16 : 0) * actW + bend * 0.45;
    const yaw = cur.yaw + run * 0.16 * (1 - 0.7 * cur.aw) * -twist + crawlA * 0.24 * sway, pyaw = cur.yaw * 0.5 + turnL * 0.6 + run * 0.10 * twist - crawlA * 0.16 * sway;
    H.set(cur.hx - kickX * 0.3 - flX * 0.08, cur.hy + gnd(cur.hx) + stoop * 0.11 - go * (1 - jog) * smooth(0.80, 0.86, cur.hy) * 0.05 + go * (0.012 + 0.026 * run - 0.006 * jog) * bob + crawlA * 0.015 * bob, ZB - go * 0.018 * sway + cur.lz * 0.35);
    W.set(H.x + 0.15 * Math.sin(pp), H.y + 0.15 * Math.cos(pp), H.z);
    NK.set(W.x + 0.38 * Math.sin(sp), W.y + 0.38 * Math.cos(sp) + 0.004 * br * brA, W.z - go * 0.012 * sway + cur.lz * 0.65 + flZ * 0.3 + bend * 0.10);
    P[N.waist].copy(W);
    // Yatarken dönüş gövde ekseni etrafında: sağ vektör dikeyde açılır
    const side3 = (y, tilt, out) => out.set(-Math.sin(y) * Math.cos(tilt), Math.sin(y) * Math.sin(tilt), Math.cos(y));
    side3(pyaw, pp, pR); side3(yaw, sp, cR);
    P[N.hipL].copy(H).addScaledVector(pR, -HPZ); P[N.hipR].copy(H).addScaledVector(pR, HPZ);
    cU.set(Math.sin(sp), Math.cos(sp), 0); cF.crossVectors(cU, cR);
    _a.copy(NK).addScaledVector(cU, -0.03);
    P[N.shL].copy(_a).addScaledVector(cR, -SHZ).addScaledVector(cF, 0.03 * cur.aw); P[N.shR].copy(_a).addScaledVector(cR, SHZ);
    P[N.shL].y += 0.007 * br * brA; P[N.shR].y += 0.007 * br * brA;
    const nk = cur.nk + .43 * guard - ang * 0.4 - slope * 0.5 + kickA * 0.4;
    if (!free[N.head]) P[N.head].set(NK.x + 0.19 * Math.sin(nk), NK.y + 0.19 * Math.cos(nk), NK.z + cur.hz);
    const hd = cur.hd + .85 * guard - ang * 0.85 + run * 0.03 * bob + 0.01 * br * brA + rlW * 0.22 + ck * 0.3 + (act === 'tq' ? 0.7 : 0) * actW + Math.abs(flX) * 0.8
      + pw * (0.10 + 0.045 * Math.sin(time * 1.3) + 0.02 * Math.sin(time * 3.7)); // uçururken baş görüntüyle oynar
    headQ.setFromEuler(_eu.set(cur.hz * 2.6 + pw * 0.05 * Math.sin(time * 1.1 + 1), -0.25 * yaw * (1 - cur.aw) - cur.lz * 2.5 - bend * 0.55 + pw * (0.09 * Math.sin(time * 0.83) + 0.03 * Math.sin(time * 2.9)), -hd, 'ZYX'));

    // Silah
    if (gunHeld) {
      rlW += ((rl >= 0 || ck > 0 ? 1 : 0) - rlW) * (1 - Math.exp(-9 * dt));
      const a = cur.ga + ang + kickA + rlW * 0.24 * (1 - cur.lw * 0.6) + jolt * 0.05 + run * 0.05 * (1 - cur.aw) * twist + 0.006 * br * brA + cur.cw * slope + flX * 0.25;
      gunQ.setFromEuler(_eu.set(cur.gr + rlW * 0.35, cur.gy + run * 0.10 * (1 - cur.aw) * twist, a, 'ZYX'));
      gunP.copy(P[N.shR]);
      gunP.x += cur.bx + rlW * 0.02; gunP.y += cur.by + R.dy - rlW * 0.05 * (1 - cur.lw) + run * 0.012 * bob; gunP.z += -0.055 + R.dz + cur.gz;
      _x.set(1, 0, 0).applyQuaternion(gunQ);
      gunP.addScaledVector(_x, -kickX);
      if (ck > 0 && FEEDS[weapon]?.grip) { // şarjör elde: silah yana yatık, namlu aşağıda, bakışın altında
        const w = smooth(0, 0.6, ck);
        gunQ.slerp(_q.setFromEuler(_eu.set(0.6, -0.3, -0.6, 'ZYX')), w);
        gunP.lerp(_a.copy(P[N.shR]).add(_b.set(-0.08, -0.2, 0.05)), w);
      }
      if (ck > 0 && !FEEDS[weapon]?.grip && self.state !== 'lean') { // besleme silahta: her duruşta çömelikteki gibi namlu yukarı, yanı bakışa dönük
        const w = smooth(0, 0.6, ck), c = POSES.crouch;
        gunQ.slerp(_q.setFromEuler(_eu.set(0.35, 0, c.ga + 0.24, 'ZYX')), w);
        gunP.lerp(_a.copy(P[N.shR]).add(_b.set(c.bx + 0.02, c.by + R.dy - 0.05, R.dz - 0.055)), w);
      }
      if (act === 'tq' || act === 'nade') heldAside = actW; else if (self.state === 'hang') heldAside += (1 - heldAside) * (1 - Math.exp(-9 * dt)); else heldAside *= Math.exp(-10 * dt);
      if (heldAside > 0.002) { // eller başka işte: silah askıda, göğüste çapraz durur
        _q.setFromEuler(_eu.set(0.5, 0.35, -0.85, 'ZYX')); gunQ.slerp(_q, heldAside);
        _a.copy(P[N.shR]).addScaledVector(cF, 0.13).addScaledVector(cU, -0.10); _a.z -= 0.12;
        gunP.lerp(_a, heldAside);
      }
      if (park > 0.002) { // silah bacağa dayalı: dipçik yerde, namlu yukarı. RPG uzun, yere yatar
        const flat = weapon === 'launcher';
        _x.set(flat ? 1 : -0.16, flat ? 0.02 : 1, flat ? 0.1 : -0.10).normalize(); _z.set(0, flat ? 0.5 : 0, 1); _z.addScaledVector(_x, -_z.dot(_x)).normalize(); _y.crossVectors(_z, _x);
        _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
        _a.set(P[N.hipR].x + 0.16, 0, P[N.hipR].z + 0.17); _a.y = gnd(_a.x, _a.z) + (flat ? 0.10 : 0.012);
        gunQ.slerp(_q, park); gunP.lerp(_a, park);
      }
      carry = act === 'swap' ? (au < 0.5 ? smooth(0, 0.48, au) : 1 - smooth(0.52, 1, au)) : carry * Math.exp(-10 * dt);
      if (carry > 0.002) { // sağ yandan dolanıp sırta
        backPose(weapon, act === 'swap' && au < 0.5 ? 0.09 : 0, _a, _q);
        gunQ.slerp(_q, carry); gunP.lerp(_a, carry).addScaledVector(cR, 0.34 * Math.sin(Math.PI * carry));
      }
    }

    // El hedefleri (bilek), HD = elin baktığı yön
    for (let s = 0; s < 2; s++) if (!severed.has(LIMBS[s])) {
      const cp = frac(phase + 0.5 * s), D = 0.58, sg = s ? 1 : -1;
      const u = cp < D ? 0.5 - cp / D : smooth(D, 1, cp) - 0.5, lift = cp < D ? 0 : Math.sin(Math.PI * (cp - D) / (1 - D));
      // sürünme: öne uzan, bastır, gövdeyi çek
      _t.set(P[3 + s].x + 0.34 + u * 0.34 * crawlA, 0, P[3 + s].z + sg * 0.06);
      _t.y = gnd(_t.x, _t.z) + (s && gunHeld ? 0.085 : 0.05) + lift * 0.09 * crawlA;
      _b.set(0.95, -0.25 + lift * 0.3, -0.1 * sg).normalize();
      if (gunHeld) {
        if (s === 1) { gunPt(R.grip, wristT); handDir.set(0.93, -0.2, -0.22).applyQuaternion(gunQ); }
        else { gunPt(R.fore, wristT); handDir.set(0.72, 0.18, 0.55).applyQuaternion(gunQ); if (rl >= 0) reloadHand(wristT); else if (ck > 0) checkHand(wristT); if (act === 'jam') jamHand(wristT); }
        if (act === 'tq') tourniquetHand(s, wristT);
        if (act === 'nade' && s === 1) nadeHand(wristT);
        if (act === 'bolt' && s === 1) boltHand(wristT);
        if (kw > 0.002) droneHand(s, wristT);
        if (s === 0 && carry > 0.002) wristT.lerp(_a.copy(P[N.waist]).addScaledVector(cU, 0.14).addScaledVector(cF, 0.27).addScaledVector(cR, -0.10), smooth(0, 0.35, carry));
        wristT.addScaledVector(handDir, -0.062);
        if (cur.cw > 0.001) { wristT.lerp(_t, cur.cw); handDir.lerp(_b, cur.cw).normalize(); }
      } else {
        // Silahsız: kalan el karşı omzu tutar
        const other = LIMBS[1 - s];
        if (severed.has(other)) wristT.copy(P[4 - s]).addScaledVector(cF, 0.09).addScaledVector(cU, -0.10).addScaledVector(cR, -sg * 0.0);
        else wristT.copy(P[3 + s]).addScaledVector(cF, 0.18).addScaledVector(cU, -0.42);
        handDir.copy(cR).multiplyScalar(-sg).addScaledVector(cF, 0.2).normalize();
        wristT.lerp(_t, cur.cw); handDir.lerp(_b, cur.cw).normalize();
      }
      if (!s && guard > .001) {
        wristT.lerp(_a.set(-.06, .09, -.135).applyQuaternion(headQ).add(P[N.head]), guard);
        handDir.lerp(_b.set(.6, .4, .7).applyQuaternion(headQ), guard).normalize();
      }
      const hung = self.state === 'hang' ? Math.max(air.risers, air.spread) : 0, sag = air.spread / (air.risers + air.spread || 1);
      if (hung > 0.001) { // kollar askıda ya da rüzgârda açık
        _t.copy(P[3 + s]).addScaledVector(cU, 0.41 - 0.36 * air.pull[s]).addScaledVector(cR, sg * 0.05).addScaledVector(cF, 0.10);
        _b.copy(P[3 + s]).addScaledVector(cU, 0.20 + 0.03 * air.side * sg).addScaledVector(cR, sg * 0.40).addScaledVector(cF, -0.07 - air.legs[s] * 0.12);
        wristT.lerp(_t.lerp(_b, sag), hung);
        handDir.lerp(_b.copy(cU).addScaledVector(cR, sg * 1.3 * sag), hung).normalize();
      }
      if (hold[s] > 0.01) { wristT.lerp(holdAt[s], hold[s]); hold[s] *= Math.exp(-16 * dt); }
      const ha = P[8 + s], el = P[6 + s];
      ha.copy(wristT);
      _d.subVectors(ha, P[3 + s]);
      _a.set(_d.y, -_d.x, sg * (s ? 0.16 : 0.10) + sg * cur.lw * 0.45); // dirsek arkaya/aşağı, yatarken dışa
      if (_d.x < 0.05) _a.x -= 0.2;
      if (kw > 0.002) { const w = kw * (s && act !== 'in' ? smooth(0.34, 0.52, du) : 1), l = _d.length(); _a.lerp(_b.set(-0.45 * l, -0.7 * l, sg * 0.7 * l), w); } // kumandada dirsek hep aşağıda-dışarıda
      if (!s) _a.lerp(_b.set(.25,.06,-.32),guard);
      if (hung > 0.001) _a.copy(cR).multiplyScalar(sg).addScaledVector(cU, -0.45).addScaledVector(cF, 0.2 - 0.5 * sag);
      easePole(s, P[3 + s], ha, dt);
      ik(P[3 + s], ha, L_UP, L_FORE, _a, el);
      const g = gnd(el.x, el.z) + 0.055;
      if (el.y < g) { _a.y += (g - el.y) * 4; _a.z += sg * (g - el.y) * 6; ik(P[3 + s], ha, L_UP, L_FORE, _a, el); if (el.y < g) el.y = g; }
      HT[s].copy(ha); HD[s].copy(handDir);
      frame(_t.copy(handDir).negate(), s === 0 && gunHeld && cur.cw < 0.5 ? _a.set(-0.2, -0.9, 0.5).applyQuaternion(gunQ) : cR, handQ[s]);
    }
    if (gunHeld && cur.cw > 0.001) { // sürünürken silah sağ elde sürüklenir
      _a.copy(P[N.haR]).addScaledVector(HD[1], 0.062);
      gunPt(R.grip, _b); gunP.addScaledVector(_a.sub(_b), cur.cw);
    }

    // Ayaklar
    for (let s = 0; s < 2; s++) if (!severed.has(LIMBS[2 + s])) {
      const sg = s ? 1 : -1, k = s ? 'fRx' : 'fLx', cp = frac(phase + 0.5 * s), D = lerp(lerp(0.62, 0.40, run), 0.27, jog);
      let x = cur[k], pt = cur[s ? 'fRp' : 'fLp'], y = Math.min(0.09, Math.abs(vel[k]) * 0.055) * up, z = ZB + sg * (HPZ + cur.sz);
      if (go > 0.001) {
        const S = D * cyc; let gx, gp, gy = 0;
        if (cp < D) { const q = cp / D; gx = S * (0.5 - q); gp = lerp(-0.22, 0, smooth(0, 0.22, q)) + 0.85 * smooth(0.55, 1, q); }
        else { const q = (cp - D) / (1 - D); gx = S * (smooth(0, 1, q) - 0.5); gy = (0.05 + 0.19 * run - 0.04 * jog) * Math.sin(Math.PI * q ** 0.8); gp = lerp(0.85 + 0.35 * run * Math.sin(Math.PI * Math.min(1, q * 1.6)), -0.22, smooth(0.25, 0.95, q)); }
        if (cp >= D) { const q = (cp - D) / (1 - D); gx -= jog * 0.35 * S * q * (1 - q) * (1 - 2 * q); } // ayak yerden kopunca geride süzülür, basmadan önce geri çekilir
        gx -= jog * 0.12 * S; // ağırlık öne düşer: ayak kalçanın az önüne basar, arkasında iter
        gp = lerp(gp, -0.55 * gx / S, backW); // geri adım: önce burun basar, en son topuk kalkar
        const wide = sg * HPZ * lerp(0.8, 1.5, Math.abs(dirZ));
        x = lerp(x, gx * dirX - 0.02 + 0.03 * run - wide * sL, go); pt = lerp(pt, gp, go); y = lerp(y, gy, go); z = lerp(z, ZB + wide * cL + gx * dirZ, go);
      }
      // Basan ayak dünyada yerinde kalır. Döngüden sapması ayak kalkınca erir, dururken küçük bir adımla kapanır
      const f = feet[s];
      if (!planted || up < 0.5) f.ex = f.ez = f.step = 0;
      else if (y < 0.006 && !f.step) {
        f.ex = f.x - x; f.ez = f.z - z;
        const l = Math.hypot(f.ex, f.ez), far = Math.min(1, 0.32 / (l || 1));
        f.ex *= far; f.ez *= far;
        if (l > 0.08 && v < 0.2 && !feet[1 - s].step) f.step = 1;
      } else { const k = Math.exp(-14 * dt); f.ex *= k; f.ez *= k; }
      if (f.step) { y += 0.045 * Math.sin(Math.PI * f.step); f.step = Math.max(0, f.step - dt / 0.3); }
      f.x = x += f.ex; f.z = z += f.ez;
      const push = s === (severed.has('legL') ? 1 : 0); // bir bacak iter, öteki sürüklenir
      if (crawlA > 0.001 && push) { const q = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2 + 1); x += 0.30 * q * crawlA; z += sg * 0.16 * q * crawlA; }
      // Tabanın en alçak noktası tam yerde olsun
      const c = Math.cos(pt), n = Math.sin(pt), sole = Math.min(0.08 * n - 0.09 * c, -0.185 * n - 0.09 * c, -0.185 * n - 0.03 * c, -0.05 * c);
      const an = P[12 + s], kn = P[10 + s], hp = P[1 + s];
      const roll = go * (pt > 0 ? 0.185 * (1 - c) + 0.09 * n : -0.08 * (1 - c) + 0.09 * n); // burun ya da topuk üstünde yuvarlanır
      an.set(x + roll * cL, gnd(x, z) - sole + y, z + roll * sL);
      if (self.state === 'hang') { // bacaklar kalçadan sarkar, salınımı oyundan gelir
        const w = air.spread, t = air.tuck, swing = air.legs[s], reach = lerp(lerp(0.80, 0.66, w), 0.71, t), a = swing + lerp(lerp(s ? -0.03 : 0.12, -0.55, w), 0.24, t), b = air.side + sg * lerp(lerp(0.03, 0.36, w), -0.03, t);
        an.set(hp.x + Math.sin(a) * reach, hp.y - Math.cos(a) * Math.cos(b) * reach, hp.z + Math.sin(b) * reach);
        pt = lerp(lerp(0.6, 1.25, w), 0.12, t);
      }
      _d.subVectors(an, hp);
      const out = sg * (0.10 + 0.45 * cur.lw + (push ? 0.5 : 0) * crawlA) * _d.length();
      _a.set(-_d.y * cL - out * sL, _d.x * cL + _d.z * sL, out * cL - _d.y * sL);
      easePole(2 + s, hp, an, dt);
      ik(hp, an, L_TH, L_SH, _a, kn);
      const g = gnd(kn.x, kn.z) + 0.075;
      if (kn.y < g) { _a.y += (g - kn.y) * 3; _a.z += sg * (g - kn.y) * 5; ik(hp, an, L_TH, L_SH, _a, kn); if (kn.y < g) kn.y = g; }
      { const t = sg * TOE * lerp(0.12, 0.3, cur.lw); const flat = TOE * Math.cos(pt); P[14 + s].set(an.x + flat * cL - t * sL, an.y - TOE * Math.sin(pt), an.z + flat * sL + t * cL); }
    }
    planted = true;
  }

  // Şarjöre vur, kurma kolunu çek, bırak
  function jamHand(T) {
    const u = au;
    T.lerp(gunPt([R.mag[0] + R.hold[0], R.mag[1] + R.hold[1] - 0.05 * (1 - smooth(0.18, 0.24, u)), 0], _a), smooth(0, 0.15, u));
    _a.fromArray(R.bolt); _a.x -= 0.09 * smooth(0.50, 0.62, u) * (1 - smooth(0.68, 0.72, u));
    T.lerp(gunPt([_a.x, _a.y, _a.z], _b), smooth(0.28, 0.46, u));
    T.lerp(gunPt(R.fore, _a), smooth(0.78, 1, u));
  }

  // İki el uylukta: sol tutar, sağ burarak sıkar
  function tourniquetHand(s, T) {
    const g = severed.has('legL') ? 1 : 0, w = smooth(0, 0.18, au) * (1 - smooth(0.85, 1, au));
    _a.lerpVectors(P[1 + g], P[10 + g], 0.55); _a.y += 0.075;
    const tw = au * actDur * 7;
    _a.x += s ? 0.05 * Math.cos(tw) : -0.02; _a.y += s ? 0.035 + 0.02 * Math.sin(tw * 2) : 0; _a.z += s ? 0.05 + 0.05 * Math.sin(tw) : -0.07;
    T.lerp(_a, w); handDir.lerp(_b.set(0.45, -0.8, s ? -0.35 : 0.35), w).normalize();
  }

  // Sağ el: cepten al, geriye geril, omuz üstünden at. Bomba au = 0.6'da elden çıkar
  function nadeHand(T) {
    const u = au, S = P[N.shR];
    T.lerp(_a.copy(P[N.waist]).addScaledVector(cR, 0.17).addScaledVector(cF, 0.10), smooth(0, 0.14, u));
    T.lerp(_a.set(S.x - 0.30, S.y + 0.20, S.z + 0.14), smooth(0.2, 0.44, u));
    T.lerp(_a.set(S.x + 0.18, S.y + 0.50, S.z + 0.02), smooth(0.48, 0.60, u));
    T.lerp(_a.set(S.x + 0.48, S.y - 0.05, S.z - 0.08), smooth(0.58, 0.72, u));
    T.lerp(gunPt(R.grip, _a), smooth(0.80, 1, u));
    handDir.lerp(_b.set(0.2, 0.95, 0), smooth(0.1, 0.3, u) * (1 - smooth(0.6, 0.72, u))).normalize();
  }

  // ---- FPV ----
  const busy = () => act === 'out' || act === 'in' || pilot;
  function stepKit(dt) {
    const e = (r) => 1 - Math.exp(-r * dt);
    if (act === 'out') { kw = 1; du = au; dl = Math.max(0, (au - 0.48) / 0.52); }
    else if (act === 'in') { kw = 1; dl = Math.max(0, 1 - au / 0.6); }
    else if (pilot) { kw += (1 - kw) * e(9); du = dl = 1; }
    else { kw *= Math.exp(-9 * dt); if (kw < 0.004) kw = 0; } // kesilince olduğu yerden silaha döner
    const out = act === 'out';
    park += ((act === 'in' ? 1 - smooth(0.62, 0.9, au) : out ? smooth(0.02, 0.13, du) : +pilot) - park) * e(20);
    bend += ((out ? 0.5 * (smooth(0, 0.07, du) - smooth(0.12, 0.2, du)) + smooth(0.33, 0.42, du) - smooth(0.46, 0.56, du) : act === 'in' ? 0.5 * (smooth(0.5, 0.62, au) - smooth(0.68, 0.85, au)) : 0) - bend) * e(18);
    gog += ((busy() ? smooth(0.24, 0.42, dl) : 0) - gog) * e(18);
    if (out && du >= 0.29 && !taken) { taken = true; flown = false; dress(); }
    if (kitOn && !busy() && kw === 0 && gog < 0.01) { kitOn = false; gog = 0; dress(); }
  }
  function openKit() {
    for (let s = 0; s < 2; s++) { holdAt[s].copy(P[N.haL + s]); hold[s] = kw > 0.02 ? 1 : hold[s]; }
    if (!kitOn) { kitOn = true; dress(); }
  }
  function cutKit() {
    if (!busy()) return;
    if (!pilot) act = null;
    pilot = false;
    if (taken && !flown && self.state !== 'dead') { taken = false; dress(); } // dron çantaya döner
  }
  const chestPt = (up, fwd, right, out) => out.copy(P[N.waist]).addScaledVector(cU, up).addScaledVector(cF, fwd).addScaledVector(cR, right);
  const dirTo = (up, fwd, right, w) => handDir.lerp(_b.set(0, 0, 0).addScaledVector(cU, up).addScaledVector(cF, fwd).addScaledVector(cR, right).normalize(), w).normalize();

  // Çanta → yan → alın → göğüs cebi → kumanda. dl geri akınca aynı yol tersine
  function droneHand(s, T) {
    const sg = s ? 1 : -1, L = dl;
    if (!s) { _a.copy(P[N.knL]); _a.y += 0.09; T.lerp(_a, park); handDir.lerp(_b.set(0.8, -0.6, 0), park).normalize(); } // boşta kalan sol el dizde
    _k.copy(T); _kd.copy(handDir);
    if (s && act !== 'in') {
      let w = smooth(0.14, 0.28, du), arc = Math.sin(Math.PI * w);
      T.lerp(chestPt(0.28, -0.43, 0.13, _a), w).addScaledVector(cU, 0.16 * arc).addScaledVector(cR, 0.14 * arc); dirTo(-0.55, -0.8, 0, w);
      w = smooth(0.30, 0.45, du); arc = Math.sin(Math.PI * w);
      _a.set(P[N.hipR].x + 0.42, 0, P[N.shR].z + 0.27); _a.y = gnd(_a.x, _a.z) + 0.17;
      T.lerp(_a, w).addScaledVector(cU, 0.10 * arc).addScaledVector(cR, 0.26 * arc); handDir.lerp(_b.set(0.25, -0.95, 0.1), w).normalize();
    }
    let w = smooth(0, 0.2, L);
    T.lerp(_a.set(0.13, lerp(0.09, 0, gog), sg * 0.10).applyQuaternion(headQ).add(P[N.head]), w); dirTo(0.75, 0.3, -sg * 0.35, w);
    w = smooth(0.44, 0.60, L); T.lerp(chestPt(0.06, 0.24, sg * 0.05, _a), w); dirTo(-0.3, 0.6, -sg * 0.6, w);
    w = smooth(0.64, 0.86, L); T.lerp(chestPt(0.13, 0.36, sg * 0.098, _a), w); dirTo(0.35, 0.85, -sg * 0.25, w);
    T.lerpVectors(_k, T, kw).addScaledVector(cR, s && !busy() && du < 0.4 ? 0.3 * Math.sin(Math.PI * kw) : 0); // arkadan dönen el omzun yanından geçer
    handDir.lerpVectors(_kd, handDir, kw).normalize();
  }

  // Gözlük başa, kumanda ellere, dron sağ ele bağlı; ölünce eldekiler yere düşer
  function placeKit(dt) {
    if (!kitOn) return;
    const dead = self.state === 'dead', g = bones[B.goggles], k = bones[B.radio], d = bones[B.drone];
    const show = gog > 0.01 || (busy() && dl > 0.14);
    g.scale.setScalar(show ? Math.max(0.05, dead ? 1 : smooth(0.12, 0.26, busy() ? dl : gog)) : 1e-4);
    _q.setFromAxisAngle(Zp, 0.55 * (1 - gog)).premultiply(bones[B.head].quaternion);
    setBone(B.goggles, _a.set(0.108, lerp(0.075, -0.004, gog), 0).applyQuaternion(bones[B.head].quaternion).add(P[N.head]), _q);
    if (dead) {
      fallV -= 9.8 * dt;
      for (const [b, h] of [[k, 0.02], [d, 0.052]]) if (b.scale.x > 0.5) { b.position.y = Math.max(gnd(b.position.x, b.position.z) + h, b.position.y + fallV * dt); b.quaternion.slerp(IDQ, 1 - Math.exp(-7 * dt)); }
      return;
    }
    fallV = 0;
    k.scale.setScalar(Math.max(1e-4, smooth(0.56, 0.66, dl) * smooth(0.2, 0.6, kw)));
    _y.copy(cU).addScaledVector(cF, -0.45).normalize(); _x.crossVectors(_y, cR); // ekranı yüze dönük
    setBone(B.radio, _a.addVectors(P[N.haL], P[N.haR]).multiplyScalar(0.5).addScaledVector(HD[0], 0.04).addScaledVector(HD[1], 0.04), _q.setFromRotationMatrix(_m.makeBasis(_x, _y, cR)));
    d.scale.setScalar(taken && !flown ? 1 : 1e-4);
    if (act === 'out' && du < 0.46) {
      _y.copy(cF).negate(); _q.setFromRotationMatrix(_m.makeBasis(cU, _y, cR)).slerp(IDQ, smooth(0.31, 0.43, du));
      _y.set(0, 1, 0).applyQuaternion(_q);
      setBone(B.drone, _a.copy(P[N.haR]).addScaledVector(HD[1], 0.062).addScaledVector(_y, -0.045), _q);
    } else d.position.y += (gnd(d.position.x, d.position.z) + 0.052 - d.position.y) * (1 - Math.exp(-16 * dt));
  }

  // Sürgü: kalk, çek, it, in. boltX geri çekilme (m), boltL kalkış (rad)
  const boltX = () => (act === 'bolt' ? 0.085 * (smooth(0.34, 0.48, au) - smooth(0.56, 0.68, au)) : 0);
  const boltL = () => (act === 'bolt' ? 1.1 * (smooth(0.20, 0.32, au) - smooth(0.70, 0.80, au)) : 0);
  const boltAt = (out) => { const l = boltL(); return gunPt([R.bolt[0] - boltX(), R.bolt[1] + 0.05 * Math.sin(l), R.bolt[2] - 0.05 + 0.05 * Math.cos(l)], out); };
  function boltHand(T) { T.lerp(boltAt(_a), smooth(0, 0.18, au) * (1 - smooth(0.82, 1, au))); }

  // Sırtta asılı silahın yeri: namlu sol omzun üstünde, dipçik sağ kalçada, yanı sırta yaslı
  function backPose(k, off, p, q) {
    const w = RIFLES[k], a = w.tilt + 0.03 * runW * Math.sin(phase * Math.PI * 4), c = Math.cos(a), n = Math.sin(a);
    _x.copy(cU).multiplyScalar(c).addScaledVector(cR, -n);
    _y.copy(cU).multiplyScalar(n).addScaledVector(cR, c);
    q.setFromRotationMatrix(_m.makeBasis(_x, _y, cF));
    return p.copy(P[N.waist]).addScaledVector(cU, 0.15).addScaledVector(cF, (appearance?.pack === 'off' ? -.17 : BACK_X[side]) - w.flat - off).addScaledVector(_x, -w.mid);
  }

  function exchange() {
    holdAt[1].copy(P[N.haR]); hold[1] = 1; backOff = 0.09;
    const spent = magState === 2;
    [weapon, back] = [back, weapon]; [optic, backOptic] = [backOptic, optic]; R = RIFLES[weapon];
    magState = backSpent ? 2 : 0; backSpent = spent;
    old.on = false; bones[B.oldMag].scale.setScalar(1e-4);
    linkGun(); dress();
  }

  function stepAct(dt) {
    if (!act) return;
    const was = au; au += dt / actDur;
    const at = (x) => was < x && au >= x;
    if (act === 'jam' && (at(0.24) || at(0.70))) { jolt = 1; kickAV += 0.4; }
    if (act === 'bolt' && (at(0.48) || at(0.68))) { jolt = 0.7; kickAV += 0.25; }
    if (act === 'swap' && at(0.5)) exchange();
    if (au >= 1) { if (act === 'out') pilot = true; if (act === 'in') kw = du = 0; act = null; }
  }
  // Araya giren hareket doldurmayı ve sürgüyü keser
  function handsFree() {
    if (!gunHeld || self.state === 'dead') return false;
    if (act === 'bolt' || act === 'jam') act = null;
    if (act) return false;
    if (rl >= 0) { rl = -1; if (weapon !== 'launcher') magState = 0; }
    return true;
  }
  function start(name, duration) {
    if (!gunHeld || self.state === 'dead' || act || pilot || rl >= 0) return false;
    act = name; au = 0; actDur = duration;
    return true;
  }

  // Sol elin şarjör değiştirme yolu; T'ye el noktasını yazar
  function reloadHand(T) {
    const u = rl, off = (u < 0.3 ? smooth(0.13, 0.24, u) : 1 - smooth(0.60, SEAT, u));
    gunPt([R.mag[0] + R.hold[0] + R.pull[0] * off, R.mag[1] + R.hold[1] + R.pull[1] * off, R.hold[2]], _a);
    _b.copy(P[N.waist]).addScaledVector(cU, 0.09).addScaledVector(cF, 0.20).addScaledVector(cR, -0.02);
    T.lerp(_a, smooth(0, 0.12, u));
    T.lerp(_b, smooth(0.25, 0.41, u) * (1 - smooth(0.44, 0.60, u)));
    if (u > 0.74) { T.lerp(gunPt(R.bolt, _a), smooth(0.74, 0.83, u)); T.lerp(gunPt(R.fore, _a), smooth(0.87, 1, u)); }
  }

  // ---- Şarjöre bakış ----
  /** Bakışın geldiği yan: yüksek siperde duvarın tersi. */
  const eyeSide = () => (self.state === 'lean' && leanSide < 0 ? -1 : 1);
  const eyeAt = (out) => { const [x, y, z] = FEEDS[weapon].grip ? EYE : ASIDE; return out.set(P[N.head].x + x, P[N.head].y + y, P[N.head].z + z * eyeSide()); };
  /** Göğsün önünde, göze pencereli yüzü ve üstü dönük duran şarjör. */
  function showPose(p, q) {
    const wall = self.state === 'lean' || self.state === 'crouch' ? 0.34 : 0.44; // siperde duvar 0,38 m önde
    p.set(Math.min(P[N.head].x + SHOW[0], wall), P[N.head].y + SHOW[1], P[N.head].z + SHOW[2] * eyeSide());
    _z.subVectors(eyeAt(_x), p).normalize(); _x.set(0, 1, 0).cross(_z).normalize(); _y.crossVectors(_z, _x);
    _d.copy(_y).multiplyScalar(Math.cos(TIP)).addScaledVector(_z, Math.sin(TIP));
    q.setFromRotationMatrix(_m.makeBasis(_x, _d, _z.crossVectors(_x, _d)));
    return p.sub(_x.fromArray(FEEDS[weapon].center).applyQuaternion(q));
  }
  /** Sol el alttan kavrar, yuvadan çeker, göz önüne getirir; ck geri akınca aynı yol tersine. Pompalı ve RPG'de el beslemede kalır. */
  function checkHand(T) {
    const { grip } = FEEDS[weapon], w = smooth(0, 0.3, ck);
    if (!grip) { T.lerp(gunPt(R.mag, _a).addScaledVector(_b.set(0, -1, 0).applyQuaternion(gunQ), 0.05), w); return; }
    const pull = 0.8 * smooth(0.3, 0.55, ck);
    showPose(_k, _q); magQ.slerpQuaternions(gunQ, _q, smooth(0.5, 1, ck));
    gunPt([R.mag[0] + R.pull[0] * pull, R.mag[1] + R.pull[1] * pull, 0], _a).lerp(_k, smooth(0.5, 1, ck));
    T.lerp(_b.fromArray(grip).applyQuaternion(magQ).add(_a), w);
    handDir.lerp(_b.set(0.35, 0.85, 0.25).applyQuaternion(magQ), w).normalize();
  }

  function placeMag() {
    const b = bones[B.mag], out = rl >= 0.13 && rl < SEAT && magState !== 2, held = rl < 0 && ck >= 0.3 && FEEDS[weapon]?.grip && magState !== 2;
    if (held) {
      _a.copy(P[N.haL]).addScaledVector(HD[0], 0.062);
      setBone(B.mag, _a.sub(_b.fromArray(FEEDS[weapon].grip).applyQuaternion(magQ)), magQ);
    } else if (out) { // elde: elin ucuna göre
      _a.copy(P[N.haL]).addScaledVector(HD[0], 0.062);
      b.position.copy(_a).sub(_b.fromArray(R.hold).applyQuaternion(gunQ));
    } else gunPt(R.mag, b.position);
    if (!held) b.quaternion.copy(gunQ);
    b.scale.setScalar(magState === 2 || (!R.loaded && !(rl >= POUCH && rl < SEAT)) ? 1e-4 : 1);
    if (optic) setBone(B.optic, gunPt(R.seat, _a), gunQ);
    boltAt(bones[B.bolt].position); bones[B.bolt].quaternion.copy(gunQ).multiply(_q.setFromAxisAngle(Xp, -boltL()));
    const n = bones[B.nade], inHand = act === 'nade' && au > 0.14 && au < 0.6;
    n.scale.setScalar(inHand ? 1 : 1e-4);
    if (inHand) { n.position.copy(P[N.haR]).addScaledVector(HD[1], 0.075); n.quaternion.copy(handQ[1]); }
  }

  function stepReload(dt) {
    if (rl < 0) return;
    const was = rl; rl += dt / rlDur;
    if (was < 0.245 && rl >= 0.245 && !kept) dropMag();
    if (magState === 2 && rl >= POUCH) magState = 0;
    const swap = R.drops ? POUCH : SEAT; // tek tek dolan silahta fişek yuvaya girince sayılır
    if (next !== null && was < swap && rl >= swap) { rounds = next; showAmmo(); }
    if (was < SEAT && rl >= SEAT) { jolt = 1; kickAV += 0.5; }
    if (was < 0.83 && rl >= 0.83) jolt = 0.6;
    if (rl >= 1) rl = -1;
  }

  function dropMag() {
    magState = 2;
    if (!R.drops) return;
    old.on = true;
    old.p.copy(bones[B.mag].position); old.a = 2 * Math.atan2(gunQ.z, gunQ.w);
    old.v.set(0.15, -0.8, 0.25); old.w = -2.5 - rnd() * 2; bones[B.oldMag].scale.setScalar(1);
  }

  function stepOldMag(dt) {
    if (!old.on) return;
    const floor = gnd(old.p.x, old.p.z) + 0.016;
    old.v.y -= 9.8 * dt; old.p.addScaledVector(old.v, dt); old.a += old.w * dt;
    if (old.p.y < floor + 0.06) old.w += (Math.PI / 2 - old.a) * 40 * dt - old.w * 8 * dt;
    if (old.p.y < floor) { old.p.y = floor; old.v.set(old.v.x * 0.4, Math.abs(old.v.y) * 0.15, old.v.z * 0.4); }
    setBone(B.oldMag, old.p, _q.setFromAxisAngle(Zp, old.a));
  }

  // ---- Fizik: parçacık + mesafe kısıtları ----
  const inv = (i) => free[i];
  function push(i, j, k) { // _d yönünde k kadar ayır
    const wi = inv(i), wj = inv(j), w = wi + wj;
    if (!w) return;
    P[i].addScaledVector(_d, -k * wi / w); P[j].addScaledVector(_d, k * wj / w);
  }
  function hinge(a, m, b, right, sign) { // diz/dirsek ters bükülmesin
    _e.subVectors(P[b], P[a]).normalize();
    _x.crossVectors(right, _e).multiplyScalar(sign);
    const l = _x.length(); if (l < 0.2) return;
    _x.multiplyScalar(1 / l);
    const k = _t.subVectors(P[m], P[a]).dot(_x);
    if (k < 0.012) { const c = (0.012 - k) * 0.5; P[m].addScaledVector(_x, c); P[a].addScaledVector(_x, -c * 0.5); P[b].addScaledVector(_x, -c * 0.5); }
  }

  function physics(h) {
    const dead = self.state === 'dead';
    for (let i = 0; i < NP; i++) if (free[i]) {
      Vel[i].y -= 9.8 * h; Vel[i].multiplyScalar(1 - 0.5 * h);
      Old[i].copy(P[i]); P[i].addScaledVector(Vel[i], h);
    }
    let below = 0;
    for (let it = 0; it < 9; it++) {
      for (const L of LINKS) {
        const [i, j, mn, mx, off, on] = L;
        if (!free[i] || !free[j]) continue;
        if (on ? !severed.has(on) : off && off.some((o) => severed.has(o))) continue;
        _d.subVectors(P[j], P[i]); const l = _d.length() || 1e-6;
        const k = l < mn ? mn - l : l > mx ? mx - l : 0;
        if (k) { _d.multiplyScalar(1 / l); push(i, j, k); }
      }
      if (free[N.butt]) for (const [i, j, l0] of gunLinks) { _d.subVectors(P[j], P[i]); const l = _d.length() || 1e-6; _d.multiplyScalar(1 / l); push(i, j, l0 - l); }
      if (dead) {
        pR.subVectors(P[N.hipR], P[N.hipL]).normalize(); cR.subVectors(P[N.shR], P[N.shL]).normalize();
        for (let s = 0; s < 2; s++) {
          if (!severed.has(LIMBS[2 + s])) hinge(1 + s, 10 + s, 12 + s, pR, 1);
          if (!severed.has(LIMBS[s])) hinge(3 + s, 6 + s, 8 + s, cR, -1);
        }
        _a.addVectors(P[N.shL], P[N.shR]).multiplyScalar(0.5).sub(P[N.waist]);
        below = Math.max(0, _x.crossVectors(_a, cR).y / 0.35); // göğüs yukarı bakıyorsa çanta altta
      }
      for (let i = 0; i < NP; i++) if (free[i]) {
        const r = RAD[i] + (dead && (side === 'player' || back) ? (i === N.shL || i === N.shR ? 0.08 : i === N.waist ? 0.07 : 0) * below : 0);
        const g = gnd(P[i].x, P[i].z) + r;
        if (P[i].y < g) P[i].y = g;
      }
    }
    let max = 0;
    for (let i = 0; i < NP; i++) if (free[i]) {
      const q = Vel[i].subVectors(P[i], Old[i]).multiplyScalar(1 / h);
      if (q.lengthSq() > 144) q.setLength(12);
      if (P[i].y < gnd(P[i].x, P[i].z) + RAD[i] + 0.012) { const f = Math.max(0, 1 - 11 * h); q.x *= f; q.z *= f; if (q.y > 0) q.y *= 0.6; }
      else if (dead && deadFor > 1.2) q.multiplyScalar(1 - 2.5 * h);
      max = Math.max(max, q.lengthSq());
    }
    if (free[N.head] && severed.has('head')) headRoll -= Vel[N.head].x * h / 0.13;
    still = max < 0.012 ? still + h : 0;
  }
  const magTip = [0.45, -0.2, 0], gunLinks = [];
  const linkGun = () => { const gunLen = R.length; gunLinks.splice(0, 3, [N.butt, N.muz, gunLen], [N.butt, N.magp, Math.hypot(magTip[0], magTip[1])], [N.muz, N.magp, Math.hypot(gunLen - magTip[0], magTip[1])]); };
  linkGun();

  // ---- Eklemlerden kemiklere ----
  function skin(dt) {
    _a.addVectors(P[N.hipL], P[N.hipR]).multiplyScalar(0.5);
    pU.subVectors(P[N.waist], _a).normalize(); pR.subVectors(P[N.hipR], P[N.hipL]).normalize();
    setBone(B.pelvis, _a, frame(pU, pR, _q)); pF.crossVectors(pU, pR);
    _a.addVectors(P[N.shL], P[N.shR]).multiplyScalar(0.5);
    cU.subVectors(_a, P[N.waist]).normalize(); cR.subVectors(P[N.shR], P[N.shL]).normalize();
    frame(cU, cR, _q2); setBone(B.chest, P[N.waist], _q2); cF.crossVectors(cU, cR);
    NK.copy(_a).addScaledVector(cU, 0.03);
    if (back) { backOff *= Math.exp(-12 * dt); backPose(back, backOff, _b, _q); setBone(B.back, _b, _q); if (backOptic) setBone(B.backOptic, _a.fromArray(RIFLES[back].seat).applyQuaternion(_q).add(_b), _q); }
    const dead = self.state === 'dead';
    if (severed.has('head')) {
      setBone(B.neck, NK, _q2);
      setBone(B.head, P[N.head], _q.setFromAxisAngle(Zp, headRoll).multiply(headQ));
    } else {
      frame(_b.subVectors(P[N.head], NK), cR, _q); setBone(B.neck, NK, _q);
      if (dead) { rel.head.slerp(IDQ, 1 - Math.exp(-3 * dt)); headQ.copy(_q).multiply(rel.head); }
      else rel.head.copy(_q).invert().multiply(headQ);
      setBone(B.head, P[N.head], headQ);
    }
    for (let s = 0; s < 4; s++) limb(s, dt, dead);
    if (gunFree) {
      _x.subVectors(P[N.muz], P[N.butt]).normalize();
      _y.subVectors(P[N.butt], P[N.magp]); _y.addScaledVector(_x, -_y.dot(_x)).normalize(); _z.crossVectors(_x, _y);
      gunQ.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); gunP.copy(P[N.butt]);
    } else { P[N.butt].copy(gunP); gunPt(R.muzzle, P[N.muz]); gunPt(magTip, P[N.magp]); }
    setBone(B.gun, gunP, gunQ);
    placeMag(); placeKit(dt);
  }

  function limb(li, dt, dead) {
    const name = LIMBS[li], arm = li < 2, s = li % 2, sg = s ? 1 : -1, off = severed.has(name);
    const b0 = arm ? ARM[s] : LEG[s], root = P[(arm ? 3 : 1) + s], mid = P[(arm ? 6 : 10) + s], end = P[(arm ? 8 : 12) + s];
    const cut = P[(arm ? 16 : 18) + s], cl = arm ? CUT_ARM : CUT_LEG, U = arm ? cU : pU, F = arm ? cF : pF, Rt = arm ? cR : pR;
    let ref = Rt;
    if (off) {
      _d.copy(U).multiplyScalar(0.86).addScaledVector(F, -0.38).addScaledVector(Rt, -sg * (arm ? 0.35 : 0.12)).normalize();
      setBone(b0, root, frame(_d, Rt, _q));
      ref = refs[name];
      setBone(b0 + 1, cut, frame(_d.subVectors(cut, mid), ref, _q));
      ref.copy(_z); // paralel taşıma: serbest parça ekseninde titremez
    } else {
      frame(_d.subVectors(root, mid), Rt, _q); setBone(b0, root, _q);
      cut.copy(root).addScaledVector(_y, -cl); setBone(b0 + 1, cut, _q);
      refs[name].copy(_z);
    }
    frame(_d.subVectors(mid, end), ref, _q); setBone(b0 + 2, mid, _q);
    if (arm) {
      if (dead || off) { rel[s].slerp(IDQ, 1 - Math.exp(-5 * dt)); handQ[s].copy(_q).multiply(rel[s]); }
      else rel[s].copy(_q).invert().multiply(handQ[s]);
      setBone(b0 + 3, end, handQ[s]);
    } else {
      _x.subVectors(P[14 + s], end).normalize();
      _z.copy(ref).addScaledVector(_x, -ref.dot(_x)).normalize(); _y.crossVectors(_z, _x);
      setBone(b0 + 3, end, _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)));
    }
  }

  function bleed(dt) {
    for (const w of bleeding) {
      w.age += dt; w.next -= dt;
      if (w.age > 14 || w.next > 0) continue;
      const beat = Math.max(0, Math.sin(w.age * 8)); // nabızla gelir, giderek damlar
      w.next = w.age < 3.5 ? 0.05 + (1 - beat) * 0.09 : 0.25 + w.age * 0.05;
      if (!self.onBleed) continue;
      const b = bones[w.bone];
      _bd.set(0, w.bone === B.neck ? 1 : -1, 0).applyQuaternion(b.quaternion);
      toWorld(_t.copy(b.position).addScaledVector(_bd, w.len), _bp);
      self.onBleed(_bp, rotW(_t.copy(_bd), _bd));
    }
  }

  // Dünya itmesini yerel hıza çevirir (m/s), sınırlı
  const local = (imp, cap, out) => { imp ? rotL(imp, out) : out.set(0, 0, 0); return out.clampLength(0, cap); };
  const release = (list) => { for (const i of list) if (!free[i]) { free[i] = 1; Vel[i].x += speed; Vel[i].z += side_; } };
  function dropGun() {
    if (!gunHeld) return;
    if (magState !== 2 && (rl >= 0.13 && rl < SEAT || ck >= 0.3 && FEEDS[weapon]?.grip)) dropMag();
    look = ck = 0;
    for (let s = 0; s < 2; s++) { holdAt[s].copy(P[N.haL + s]); hold[s] = 1; }
    cutKit();
    gunHeld = false; gunFree = true; rl = -1; act = null; carry = 0;
    release([N.butt, N.muz, N.magp]);
    Vel[N.muz].y -= 0.6; Vel[N.magp].z += 0.5 + rnd() * 0.5;
  }

  const self = {
    group, state: 'crouch', severed, onBleed: null,

    setState(s) {
      if (self.state === 'dead') return;
      if (s === 'dead') return self.die();
      if (!POSES[s]) return;
      if (!LOW.has(s)) cutKit();
      const legs = severed.has('legL') || severed.has('legR');
      self.state = legs && s !== 'prone' ? 'crawl' : s;
    },
    /** Yüksek siperin ucu: -1 sol, 1 sağ. 0 verilirse 'blind' yeniden siperin üstünden uzanır. */
    setLean(side) { leanSide = Math.sign(side) || 0; },
    /** Havadaki uzuvlar: risers askıda, spread düşüşte, tuck inişe hazır (0..1) · legs, side: bacak salınımı (radyan) · pull: çekilen kumanda [sol, sağ] */
    air,
    setFacing(angle, instant = false) { face = angle; if (instant && self.state !== 'dead') { head = angle; headV = 0; heading(); } },
    get appearance() { return appearance; },
    setAppearance(next) {
      if (side !== 'player') return;
      const firstFit = !appearance;
      appearance = next;
      fit();
      if (firstFit) dress();
    },
    get steps() { return Math.floor(phase * 2); }, // yere basan ayak sayacı: adım sesi bununla eşleşir
    get weapon() { return weapon; },
    get back() { return back; },
    setWeapon(name) {
      if (!RIFLES[name] || !gunHeld) return false;
      weapon = name; R = RIFLES[name]; optic = R.seat ? 'reddot' : null; rl = -1; look = 0; magState = 0; cutKit(); act = null; old.on = false;
      bones[B.oldMag].scale.setScalar(1e-4); linkGun(); dress();
      return true;
    },
    get optic() { return optic; },
    setOptic(name) { return name === optic; },
    /** spent: RPG'nin roketi atılmış. */
    setBack(name, spent = false) {
      if (name && !RIFLES[name]) return false;
      back = name || null; backSpent = spent; backOptic = back && RIFLES[back].seat ? 'reddot' : null; dress();
      return true;
    },
    /** Sürenin yarısında silahlar yer değiştirir; doldurma ve sürgü yarıda kesilir. */
    swapWeapons(duration = 0.6) {
      return !!back && !pilot && handsFree() && start('swap', duration);
    },
    boltCycle: (duration = 1.1) => start('bolt', duration),
    clearJam: (duration = 1) => start('jam', duration),
    tourniquet: (duration = 2) => start('tq', duration),
    throwGrenade: (duration = 1.4) => start('nade', duration),
    flinch(dir) {
      if (self.state === 'dead') return;
      if (act === 'out' || pilot) cutKit();
      local(dir, 1, _a); flXV -= _a.x * 2.4 || 1.2; flZV += _a.z * 2.4; kickAV += (rnd() - 0.5) * 1.6;
    },
    cancel() { cutKit(); act = null; }, // turnike ya da dron tuşu erken bırakılınca
    /** Çantada asılı dron (0-2). Kalkışta bir eksiğiyle çağrılır. */
    setDrone(count) { drones = clamp(Math.round(count) || 0, 0, 2); if (pilot || !busy()) taken = false; dress(); },
    /** Biter bitmez kumanda duruşunda kalır; piloting(true) yerdeki dronu kaldırır. Vurulma, cancel ve ayağa kalkma keser. */
    droneOut(duration = 1.8) {
      if (pilot || !LOW.has(self.state) || !handsFree() || !start('out', duration)) return false;
      openKit(); return true;
    },
    piloting(on) {
      if (!on) return cutKit();
      if (!gunHeld || self.state === 'dead') return;
      if (!pilot) { openKit(); for (let s = 0; s < 2; s++) hold[s] = 1; }
      act = null; rl = -1; pilot = flown = true; taken = taken && drones > 0; dress();
    },
    droneIn(duration = 1.2) {
      if (!gunHeld || self.state === 'dead' || act || !kitOn) return false;
      if (taken && !flown) { taken = false; dress(); }
      pilot = false; return start('in', duration);
    },
    aimAt(pos) { aimPoint.copy(pos); hasAim = true; },
    kick() {
      if (!gunHeld || self.state === 'dead' || busy()) return;
      kickV += 1.35 * R.recoil; kickAV += (0.75 + rnd() * 0.35) * R.recoil;
      if (weapon === 'launcher') magState = 2; // roket çıktı; reload yenisini takar
    },
    /** from: kaçta kaçından başlasın (şarjör zaten elde) · rounds: takılacak şarjörün mermisi · keep: eski şarjör yere düşmez, yeleğe döner. */
    reload(duration = 2.4, { from = 0, rounds: load = null, keep = false } = {}) {
      if (!gunHeld || self.state === 'dead' || rl >= 0 || act || pilot) return;
      rl = from; rlDur = duration; kept = keep; next = load; look = 0;
      if (from) { holdAt[0].copy(P[N.haL]); hold[0] = 1; if (!keep) dropMag(); }
    },
    /** Silahtaki mermi ve yelekteki yedek (şarjör, fişek ya da roket). İlk çağrıdan sonra şarjörün içi çizilir. setWeapon'dan sonra çağrılır. */
    setAmmo(count, spare = 0) {
      const same = rounds !== null; rounds = count; spares = spare;
      if (weapon === 'launcher') magState = count ? 0 : 2;
      if (same) showAmmo(); else dress();
    },
    /** V: 0 şarjör silahta, 1 göz önünde. Süreyi oyun tutar. */
    inspect(k) { look = k; },
    /** Şarjöre bakan gözün ve bakılan noktanın dünya yeri; nokta biraz aşağıda ki yelekteki yedekler de kareye girsin. */
    peek(eye, focus) {
      toWorld(eyeAt(_t), eye);
      const { grip, center } = FEEDS[weapon];
      if (grip) { showPose(_k, _q); _t.fromArray(center).applyQuaternion(_q).add(_k); _t.x -= 0.03; _t.y -= 0.045; } else gunPt(center, _t);
      toWorld(_t, focus);
    },
    protect(seconds) { guardTime = Math.max(guardTime, seconds); },
    get guarding() { return guard; },
    mouth: (out) => toWorld(_t.set(.14, -.07, 0).applyQuaternion(headQ).add(P[N.head]), out),
    muzzle: (out) => toWorld(gunPt(R.muzzle, _t), out),
    ejector: (out) => toWorld(gunPt(R.ejector, _t), out),

    hitTest(from, to) {
      const o = rotL(_a.subVectors(from, group.position), _t), d = rotL(_a.subVectors(to, from), _bd);
      let best = 2, part = null;
      const test = (name, a, b, r) => { const t = capsule(o, d, a, b, r); if (t < best) { best = t; part = name; } };
      if (!severed.has('head')) test('head', P[N.head], P[N.head], 0.135);
      _hit.addVectors(P[N.shL], P[N.shR]).multiplyScalar(0.5);
      test('torso', P[N.waist], _hit, 0.14); test('torso', P[N.shL], P[N.shR], 0.09); test('torso', P[N.hipL], P[N.hipR], 0.11);
      test('torso', _e.addVectors(P[N.hipL], P[N.hipR]).multiplyScalar(0.5), P[N.waist], 0.13);
      for (let s = 0; s < 2; s++) {
        const A = LIMBS[s], G = LIMBS[2 + s];
        if (!severed.has(A)) { test(A, P[3 + s], P[6 + s], 0.055); test(A, P[6 + s], P[8 + s], 0.045); }
        if (!severed.has(G)) { test(G, P[1 + s], P[10 + s], 0.085); test(G, P[10 + s], P[12 + s], 0.065); }
      }
      return part && { part, t: best, point: new THREE.Vector3().lerpVectors(from, to, best) };
    },

    sever(part, impulse) {
      if (!PARTS[part] || severed.has(part)) return false;
      severed.add(part); dress(); asleep = false; still = 0; deadFor = Math.min(deadFor, 1);
      release(PARTS[part]);
      local(impulse, 9, _a);
      for (const [k, i] of PARTS[part].entries()) { // uca doğru farklı hız: parça döner
        Vel[i].addScaledVector(_a, 0.75 + 0.35 * k);
        Vel[i].y += 0.4 + rnd() * 0.6; Vel[i].x += (rnd() - 0.5) * 1.2; Vel[i].z += (rnd() - 0.2) * 1.2;
      }
      const li = LIMBS.indexOf(part);
      bleeding.push(part === 'head' ? { bone: B.neck, len: 0.1, age: 0, next: 0 }
        : { bone: li < 2 ? ARM[li] : LEG[li - 2], len: li < 2 ? CUT_ARM : CUT_LEG, age: 0, next: 0 });
      if (part === 'head') self.die(impulse);
      else if (li < 2) dropGun();
      else if (self.state !== 'dead' && self.state !== 'prone') self.setState('crawl');
      return true;
    },

    die(impulse) {
      asleep = false; still = 0;
      if (self.state !== 'dead') {
        self.state = 'dead'; deadFor = 0;
        if (side === 'enemy') mesh.material = getMaterial();
        dropGun();
        for (let i = 0; i < 16; i++) if (!free[i]) release([i]);
        // Dizler boşalır; hangi dizin önce çözüldüğü rastgele
        const k = 0.5 + rnd() * 1.1, m = 0.5 + rnd() * 1.1;
        if (!severed.has('legL')) { Vel[N.knL].x += k; Vel[N.knL].z -= rnd() * 0.5; }
        if (!severed.has('legR')) { Vel[N.knR].x += m; Vel[N.knR].z += rnd() * 0.5; }
        const roll = (rnd() - 0.5) * 1.4;
        Vel[N.shL].z += roll; Vel[N.shR].z += roll; Vel[N.shL].x += (rnd() - 0.5) * 1.2; Vel[N.shR].x += (rnd() - 0.5) * 1.2;
      } else deadFor = Math.min(deadFor, 1);
      local(impulse, 7, _a);
      const share = [0.7, 0.45, 0.45, 1, 1, 1.05, 0.8, 0.8, 0.7, 0.7, 0.25, 0.25, 0.1, 0.1, 0.05, 0.05];
      for (let i = 0; i < 16; i++) if (!(i > 4 && [...severed].some((p) => PARTS[p].includes(i)))) Vel[i].addScaledVector(_a, share[i]);
    },

    update(dt) {
      if (!(dt > 0)) return;
      const gp = group.position, dead = self.state === 'dead';
      if (!dead) { // yön: nişan durumlarında hedef, yoksa setFacing
        let want = self.state === 'lean' ? face - (leanSide || 1) * 1.2 : face; // omuz siperde, yüz uca dönük
        if (hasAim && gunHeld && FACES.has(self.state)) {
          const dx = aimPoint.x - gp.x, dz = aimPoint.z - gp.z, l = Math.hypot(dx, dz);
          if (l > 0.3) want = Math.atan2(-dz, dx) + Math.asin(clamp(gunP.z / l, -0.5, 0.5)) - group.rotation.y;
        }
        const x = Math.atan2(Math.sin(head - want), Math.cos(head - want));
        const w = Math.abs(x) < 0.5 && FACES.has(self.state) ? 18 : FACES.has(self.state) && Math.abs(cur.lz) > 0.01 ? 14 : 8, t = (headV + w * x) * dt, e = Math.exp(-w * dt);
        if (first) { head = want; headV = 0; } else { headV = (headV - w * t) * e; head += (x + t) * e - x; }
      }
      heading();
      if (first) { last.copy(gp); lastC = cs; lastS = sn; first = planted = false; }
      if (!dead) {
        _b.subVectors(gp, last); rotL(_b, _a);
        const k = 1 - Math.exp(-10 * dt);
        speed += (clamp(_a.x / dt, -6, 6) - speed) * k; side_ += (clamp(_a.z / dt, -6, 6) - side_) * k;
        if (self.state === 'hang') { speed = side_ = 0; planted = false; } // havada adım atılmaz
        // Kopmuş parça ve düşmüş silah dünyada yerinde kalır; asker yürür ve döner
        const c = cs * lastC + sn * lastS, n = sn * lastC - cs * lastS;
        const turn = (p) => { const px = p.x; p.x = px * c - p.z * n; p.z = px * n + p.z * c; };
        for (let i = 0; i < NP; i++) if (free[i]) { turn(P[i]); P[i].sub(_a); turn(Vel[i]); }
        for (const f of feet) { turn(f); f.x -= _a.x; f.z -= _a.z; }
        if (_a.lengthSq() > 0.25) planted = false; // ışınlandı: ayaklar yeni yerde başlar
        for (const r of LIMBS) if (severed.has(r)) turn(refs[r]);
        if (old.on) { turn(old.p); old.p.sub(_a); turn(old.v); }
      }
      last.copy(gp); lastC = cs; lastS = sn;
      bleed(dt);
      if (asleep) return;
      time += dt;
      if (!dead) {
        for (let i = 0; i < NP; i++) if (!free[i]) Old[i].copy(P[i]);
        stepReload(dt); stepAct(dt); pose(dt * tempo);
      } else deadFor += dt;
      stepOldMag(dt);
      const n = Math.ceil(dt * 75);
      if (dead || gunFree || severed.size) for (let i = 0; i < n; i++) physics(dt / n);
      skin(dt);
      if (!dead) for (let i = 0; i < NP; i++) if (!free[i]) Vel[i].subVectors(P[i], Old[i]).multiplyScalar(1 / dt).clampLength(0, 4);
      if (dead && deadFor > 1 && (still > 0.4 || deadFor > 7)) asleep = true; // ceset artık bedava
      let r = 2.6;
      if (severed.size || gunFree || old.on) { for (const p of P) r = Math.max(r, p.length() + 1.2); if (old.on) r = Math.max(r, old.p.length() + 1); }
      mesh.boundingSphere.radius = r;
    },
    dispose() { dropStock(); if (body) removeOutfit(body); group.removeFromParent(); skeleton.dispose(); }, // geometri ve malzeme paylaşılır
  };
  self.update(1 / 60); // ilk karede poz hazır
  first = true;
  self.joints = P; // menünün hedef köşesi ve deneme sayfası için
  return self;
}
