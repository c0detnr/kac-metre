// Patlayan prop'lar ve yerden alınan silahlar: hepsi tek BatchedMesh, tek draw call (gölgeyle iki).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { grimy } from './shaders.js';
import { Mesher, RIFLES, buildRifle, buildSight, buildOptic, buildDrone, ROTORS, ROTOR_Y } from './rifle.js';

const MAX = 128;
const PI = Math.PI;
// Yarı boyutlar (m): mermi bu kutuya çarpar. Yerel x aracın boyudur, burnu +x'te.
const SIZE = { barrel: [0.3, 0.45, 0.3], crate: [0.5, 0.42, 0.3], vehicle: [3.1, 1.25, 1.1] };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color();

/** Geometriyi yerine koyar ve tek renge boyar. */
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1)));
  _c.set(color);
  const n = g.attributes.position.count, colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) _c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
// Uzun kenarlar bölünür ki enkazda bükülebilsin
const cuts = (l) => Math.max(1, Math.min(8, Math.round(l / 0.4)));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d, cuts(w), cuts(h), cuts(d));
const tube = (r, l, n = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, l, n, cuts(l));

/** Yanık enkaz: köşeler konuma bağlı kayar (birleşik kenar açılmaz), renk is ve pasa döner. */
function burn(geo, bend, freq = 2.1) {
  const p = geo.attributes.position, c = geo.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = bend * Math.min(1, 0.25 + y);
    const rust = Math.max(0, Math.sin(x * 3.1 + y * 5.3) * Math.sin(z * 4.7 - y * 2.9 + x));
    c.setXYZ(i, 0.012 + 0.055 * rust + 0.1 * c.getX(i), 0.011 + 0.022 * rust + 0.08 * c.getY(i), 0.010 + 0.010 * rust + 0.08 * c.getZ(i));
    p.setXYZ(i, x + k * Math.sin(y * freq * 1.7 + z * freq + 1), Math.max(0, y - k * (0.6 + 0.6 * Math.sin(x * freq + z * freq * 1.3))), z + k * Math.sin(x * freq * 1.3 + y * freq + 4));
  }
  geo.computeVertexNormals();
  return geo;
}

function barrel(dead) {
  const profile = [[0.285, 0], [0.29, 0.02], [0.28, 0.05], [0.28, 0.28], [0.297, 0.3], [0.28, 0.32], [0.28, 0.57], [0.297, 0.59], [0.28, 0.61], [0.28, 0.84], [0.292, 0.86], [0.29, 0.89]];
  const shell = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), dead ? 22 : 18, 0, dead ? PI * 1.72 : PI * 2);
  if (dead) return burn(mergeGeometries([part(shell, 0x4a2a1c), part(new THREE.CircleGeometry(0.3, 14), 0x3a2a20, 0.42, 0.05, 0.2, -PI / 2 + 0.25)]), 0.17, 5);
  return mergeGeometries([
    part(shell, 0x5c3324),
    part(new THREE.CircleGeometry(0.28, 18), 0x4a2c20, 0, 0.865, 0, -PI / 2),
    part(tube(0.284, 0.13, 18), 0x9a8a5c, 0, 0.445), // soluk uyarı kuşağı
    part(tube(0.035, 0.03, 8), 0x2a2622, 0.17, 0.88), part(tube(0.022, 0.03, 8), 0x2a2622, -0.18, 0.88, 0.05),
  ]);
}

function crate(dead) {
  const parts = [];
  if (dead) {
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, r = 0.12 + (i % 5) * 0.13;
      parts.push(part(box(0.35 + (i % 4) * 0.14, 0.1, 0.022), 0x3a2c1c, Math.cos(a) * r * 1.4, 0.05 + (i % 3) * 0.09, Math.sin(a) * r, i * 1.3, a, (i % 3 - 1) * 0.5));
    }
    parts.push(part(box(0.7, 0.03, 0.4), 0x3a2c1c, 0, 0.03));
    return burn(mergeGeometries(parts), 0.05, 6);
  }
  const chest = (x, y, z, ry) => {
    const list = [part(box(0.9, 0.36, 0.42), 0x2a2116)];
    for (const s of [-1, 1]) {
      for (let r = 0; r < 3; r++) list.push(part(box(0.94, 0.112, 0.025), [0x5d5136, 0x564a31, 0x63573b][r], 0, -0.125 + r * 0.124, s * 0.215));
      for (const e of [-0.33, 0.33]) list.push(part(box(0.07, 0.4, 0.03), 0x4c412b, e, 0, s * 0.235));
      list.push(part(box(0.035, 0.05, 0.3), 0x7b6c4c, s * 0.475, 0.04)); // ip kulp
    }
    for (let k = 0; k < 3; k++) list.push(part(box(0.96, 0.025, 0.142), 0x605439, 0, 0.195, (k - 1) * 0.15));
    list.push(part(box(0.34, 0.08, 0.004), 0xa79a72, 0, 0.0, 0.2295)); // boyalı şerit
    for (const e of [-0.22, 0.22]) list.push(part(box(0.05, 0.09, 0.02), 0x23231f, e, 0.15, 0.24));
    const g = mergeGeometries(list);
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1)));
    return g;
  };
  return mergeGeometries([chest(0, 0.2, 0, 0), chest(-0.05, 0.615, 0.02, 0.16)]);
}

function vehicle(dead) {
  const green = 0x464a38, dark = 0x34372b, black = 0x161613, parts = [];
  const add = (...a) => parts.push(part(...a));
  for (const z of [-0.42, 0.42]) add(box(5.9, 0.16, 0.1), black, 0, 0.78, z); // şasi
  for (const x of [2.05, -1.15, -2.2]) for (const s of [-1, 1]) {
    if (dead && x < -2 && s > 0) continue; // bir tekerlek fırlamış
    add(tube(dead ? 0.33 : 0.48, 0.28, 16), black, x, dead ? 0.36 : 0.48, s * 0.88, PI / 2);
    add(tube(0.2, 0.3, 10), dark, x, dead ? 0.36 : 0.48, s * 0.885, PI / 2);
  }
  // Kaput, ızgara, çamurluk, tampon
  add(box(1.25, 0.62, 1.2), green, 2.2, 1.2); add(box(0.05, 0.46, 0.8), black, 2.84, 1.16);
  for (const s of [-1, 1]) {
    add(box(1.2, 0.07, 0.42), dark, 2.05, 1.08, s * 0.84);
    if (!dead) add(tube(0.1, 0.06, 12), 0x8a8a7a, 2.86, 1.2, s * 0.5, 0, 0, PI / 2);
  }
  add(box(0.14, 0.2, 2.1), dark, 2.98, 0.72);
  // Kabin: direkler, tavan, arka duvar, kapılar; camlar boşluk olarak koyu
  add(box(1.25, 0.72, 1.96), green, 0.95, 1.28); add(box(1.3, 0.07, 1.98), green, 0.92, 2.3); add(box(0.07, 1.3, 1.96), green, 0.34, 1.65);
  for (const s of [-1, 1]) for (const x of [1.54, 0.38]) add(box(0.08, 0.72, 0.08), green, x, 1.95, s * 0.93);
  if (!dead) { add(box(1.1, 0.56, 1.8), 0x0c0f10, 0.94, 1.94); add(box(0.04, 0.6, 0.06), green, 1.55, 1.94); }
  // Kasa
  add(box(3.1, 0.1, 2.15), dark, -1.35, 1.06);
  for (const s of [-1, 1]) for (let r = 0; r < (dead ? 1 : 3); r++) add(box(3.1, 0.17, 0.05), green, -1.35, 1.24 + r * 0.2, s * 1.06);
  add(box(0.05, 0.6, 2.1), green, -2.9, 1.4);
  for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(1.04, 0.025, 5, 12, PI), black, -2.8 + i * 0.72, 1.62, 0, 0, PI / 2);
  if (dead) return burn(mergeGeometries(parts), 0.2, 1.7);
  // Branda: tepesi yayvan yarım silindir
  add(new THREE.CylinderGeometry(1.08, 1.08, 3.05, 14, 4, true, 0, PI), 0x57553f, -1.36, 1.6, 0, 0, 0, PI / 2);
  add(new THREE.CircleGeometry(1.06, 14, 0, PI), 0x2c2b22, -2.84, 1.6, 0, 0, -PI / 2);
  return mergeGeometries(parts);
}

const OPTICS = RIFLES.m416.optics;
const seats = {}; // silah → sandık üstündeki nişangâhın yerel matrisi

/** rifle.js parçasını bu BatchedMesh'in biçimine (konum, normal, renk; dizinsiz) çevirir. */
function plain(m) {
  const full = m.build(), g = full.toNonIndexed(), c = g.attributes.color, colors = new Float32Array(c.count * 3);
  for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) colors[i * 3 + k] = Math.min(1, c.array[i * 4 + k] * 1.7 + 0.012); // yerde okunsun
  for (const k of ['uv', 'skinIndex', 'skinWeight']) g.deleteAttribute(k);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  full.dispose();
  return g;
}

/** Askerin elindeki modelin aynısı; küçük sandığın üstünde, yanı kameraya yatık. */
function gun(kind, mounted) {
  const m = new Mesher(0.75), w = RIFLES[kind];
  buildRifle(m, kind, 0, w.loaded ? [{ bone: 0, at: w.mag }] : []);
  const g = plain(m), x = -w.mid - (kind === 'launcher' ? 0.05 : 0);
  g.translate(x, 0, 0).rotateX(-0.6);
  g.computeBoundingBox();
  const y = 0.222 - g.boundingBox.min.y, z = -(g.boundingBox.min.z + g.boundingBox.max.z) / 2;
  g.translate(0, y, z);
  const place = new THREE.Matrix4().makeTranslation(0, y, z).multiply(new THREE.Matrix4().makeRotationX(-0.6)).multiply(new THREE.Matrix4().makeTranslation(x, 0, 0));
  const s = new Mesher(0.75);
  buildSight(s, kind, mounted, 0);
  if (w.seat) seats[kind] = place.clone().multiply(new THREE.Matrix4().makeTranslation(...w.seat));
  return s.idx.length ? mergeGeometries([g, plain(s).applyMatrix4(place)]) : g;
}

/** Tek başına nişangâh: gerçek boyu birkaç santim, uzaktan seçilsin diye sandıkta iki kat büyük. */
function sight(kind) {
  const m = new Mesher();
  buildOptic(m, kind, 0);
  return plain(m).scale(2, 2, 2).rotateY(0.5).translate(0, 0.222, 0);
}

/** Uçan dron: burnu +x, başlık altında. `spin(dt, throttle 0..1)` pervaneleri döndürür, `warhead.visible` başlığı gizler. */
export function createDroneMesh({ scale = 2 } = {}) { // gerçek boyu 28 cm; uzaktan seçilsin diye iki kat
  const group = new THREE.Group(), body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const piece = (name) => { const m = new Mesher(); buildDrone(m, 0, new THREE.Matrix4().makeScale(scale, scale, scale), [name]); const o = new THREE.Mesh(plain(m), body); o.castShadow = true; group.add(o); return o; };
  piece('body'); group.warhead = piece('warhead');
  // Pervane: iki kanat + dönüş bulanıklığı, saydamlık köşe renginde
  const disc = new THREE.CircleGeometry(0.066 * scale, 18).rotateX(-PI / 2), blade = new THREE.PlaneGeometry(0.13 * scale, 0.013 * scale).rotateX(-PI / 2);
  const alpha = (g, a) => g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [0.34, 0.35, 0.36, a]).flat(), 4));
  const rotors = new THREE.InstancedMesh(mergeGeometries([alpha(disc, 0.3), alpha(blade.translate(0, 0.002, 0), 0.75)]), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.5 }), 4);
  rotors.frustumCulled = false; group.add(rotors);
  let a = 0;
  group.spin = (dt, throttle = 0.5) => {
    a = (a + dt * (55 + 50 * throttle)) % (PI * 2);
    ROTORS.forEach(([x, z], i) => rotors.setMatrixAt(i, _m.makeRotationY(i % 3 ? -a - i : a + i).setPosition(x * scale, ROTOR_Y * scale, z * scale)));
    rotors.instanceMatrix.needsUpdate = true;
  };
  group.spin(0);
  return group;
}

function pickup(weapon, mounted = false) {
  const steel = 0x2b2d2c, green = 0x5a5f42, parts = [];
  const add = (...a) => parts.push(part(...a));
  add(box(0.72, 0.2, 0.36), 0x4e4430, 0, 0.1); add(box(0.76, 0.025, 0.4), 0x6b6047, 0, 0.21);
  if (weapon === 'ammo') {
    add(box(0.32, 0.2, 0.16), green, -0.12, 0.325); add(box(0.33, 0.025, 0.17), 0x474b35, -0.12, 0.43); add(box(0.14, 0.015, 0.02), steel, -0.12, 0.47); add(box(0.2, 0.05, 0.002), 0xb5a878, -0.12, 0.34, 0.082);
    for (let i = 0; i < 3; i++) add(box(0.17, 0.03, 0.062), steel, 0.2, 0.24 + i * 0.032, 0.02 * i - 0.02, 0, 0.5 + i * 0.35);
  } else if (OPTICS.includes(weapon)) parts.push(sight(weapon));
  else if (weapon === 'fpv') { const m = new Mesher(); buildDrone(m, 0); parts.push(plain(m).scale(1.7, 1.7, 1.7).rotateX(0.25).rotateY(0.6).translate(0, 0.33, 0)); }
  else {
    parts.push(gun(weapon, mounted));
    if (weapon === 'shotgun') for (let i = 0; i < 4; i++) add(tube(0.012, 0.065, 7), 0x7a2f24, -0.1 + i * 0.05, 0.236, 0.15, PI / 2, 0, i * 0.3);
  }
  return mergeGeometries(parts);
}

export function createProps(scene, { groundY = () => 0 } = {}) {
  const shapes = {};
  for (const [type, build] of Object.entries({ barrel, crate, vehicle })) { shapes[type] = build(false); shapes[type + '-dead'] = build(true); }
  for (const weapon of ['m416', 'aug', 'sniper', 'mg', 'shotgun', 'launcher', 'ammo', 'fpv', ...OPTICS]) {
    shapes[weapon] = pickup(weapon);
    if (RIFLES[weapon]?.seat) shapes[weapon + '-rail'] = pickup(weapon, true);
  }
  for (const o of OPTICS) { const m = new Mesher(0.75); buildOptic(m, o, 0); shapes['on-' + o] = plain(m); }
  const total = Object.values(shapes).reduce((n, g) => n + g.attributes.position.count, 0);

  const material = grimy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.1, side: THREE.DoubleSide }), { value: 0 });
  const mesh = new THREE.BatchedMesh(MAX, total, 0, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // her örnek kendi başına elenir
  mesh.sortObjects = false;
  const ids = {};
  for (const [name, geo] of Object.entries(shapes)) { ids[name] = mesh.addGeometry(geo); geo.dispose(); }
  scene.add(mesh);

  const list = [], pickups = [];
  let time = 0;
  const white = new THREE.Color(1, 1, 1), tint = new THREE.Color();

  function spawn(shape) {
    const id = mesh.addInstance(ids[shape]);
    mesh.setColorAt(id, white);
    return id;
  }
  // Renk dokusu baştan var olsun, ilk prop'ta shader yeniden derlenmesin
  mesh.deleteInstance(spawn('ammo'));

  function place(o, lift = 0, tiltX = 0, tiltZ = 0) {
    _e.set(tiltX, o.rot, tiltZ, 'YXZ');
    mesh.setMatrixAt(o.id, _m.compose(_p.set(o.x, o.y + lift, o.z), _q.setFromEuler(_e), _s.set(1, 1, 1)));
    _e.order = 'XYZ';
  }

  function add({ type, x, z, rot = 0 }) {
    const prop = { type, x, y: groundY(x, z), z, rot, dead: false, age: 0, id: spawn(type) };
    place(prop);
    list.push(prop);
    return prop;
  }

  /** Doğru parçası - dönük kutu. Patlamış varil ve sandık mermi tutmaz, araç enkazı tutar. */
  function hitTest(from, to) {
    let best = null, near = Infinity;
    for (const prop of list) {
      if (prop.dead && prop.type !== 'vehicle') continue;
      const half = SIZE[prop.type], c = Math.cos(prop.rot), s = Math.sin(prop.rot);
      const ax = from.x - prop.x, az = from.z - prop.z, dx = to.x - from.x, dz = to.z - from.z;
      _a.set(ax * c - az * s, from.y - prop.y - half[1], ax * s + az * c);
      _d.set(dx * c - dz * s, to.y - from.y, dx * s + dz * c);
      let t0 = 0, t1 = 1;
      for (let i = 0; i < 3; i++) {
        const a = _a.getComponent(i), d = _d.getComponent(i);
        if (Math.abs(d) < 1e-9) { if (Math.abs(a) > half[i]) t1 = -1; continue; }
        const u = (-half[i] - a) / d, w = (half[i] - a) / d;
        t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
      }
      if (t0 <= t1 && t0 < near) { near = t0; best = prop; }
    }
    return best && { prop: best, point: new THREE.Vector3().lerpVectors(from, to, near), t: near };
  }

  function explode(prop) {
    if (prop.dead) return;
    prop.dead = true;
    prop.age = 0;
    prop.lean = (Math.random() - 0.5) * (prop.type === 'vehicle' ? 0.16 : 0.5);
    mesh.setGeometryIdAt(prop.id, ids[prop.type + '-dead']);
  }

  function drop({ weapon, x, z, optic = null }) {
    const on = RIFLES[weapon]?.optics.includes(optic) ? optic : null;
    const pickup = { weapon, optic: on, x, y: groundY(x, z), z, rot: (Math.random() - 0.5) * 0.7, id: spawn(on ? weapon + '-rail' : weapon), opticId: on ? spawn('on-' + on) : -1 };
    place(pickup);
    if (on) mesh.setMatrixAt(pickup.opticId, _m.multiply(seats[weapon]));
    pickups.push(pickup);
    return pickup;
  }

  function take(pickup) {
    const i = pickups.indexOf(pickup);
    if (i < 0) return;
    pickups.splice(i, 1);
    mesh.deleteInstance(pickup.id);
    if (pickup.optic) mesh.deleteInstance(pickup.opticId);
  }

  function update(dt) {
    time += dt;
    for (const prop of list) {
      if (!prop.dead || prop.age >= 1) continue;
      prop.age = Math.min(1, prop.age + dt / (prop.type === 'vehicle' ? 0.55 : 0.8));
      const u = prop.age, hop = (prop.type === 'vehicle' ? 0.5 : 1.3) * 4 * u * (1 - u);
      place(prop, hop, prop.lean * u, prop.lean * 0.6 * u + (prop.type === 'vehicle' ? 0 : Math.sin(u * PI) * 0.8));
    }
    // Yavaş, kısa parıltı: göz bulur, neon gibi durmaz
    const glint = 1.35 + 0.75 * Math.max(0, Math.sin(time * 2.2)) ** 6;
    tint.setScalar(glint);
    for (const p of pickups) { mesh.setColorAt(p.id, tint); if (p.optic) mesh.setColorAt(p.opticId, tint); }
  }

  function clear() {
    for (const o of [...list, ...pickups]) { mesh.deleteInstance(o.id); if (o.optic) mesh.deleteInstance(o.opticId); }
    list.length = pickups.length = 0;
  }

  return { list, pickups, add, hitTest, explode, drop, take, update, clear };
}
