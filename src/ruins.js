// Ternograd ve sonsuz dünyanın ortak duvar, enkaz, bitki ve malzemeleri.
import * as THREE from 'three';
import { mood, noiseTexture } from './shaders.js';

export const TAU = Math.PI * 2, PI = Math.PI;
const { lerp, clamp } = THREE.MathUtils;

// Her yerleştirme aynı tohumdan: oyuncu yeri tanır.
let state = 5;
export const reseed = (n) => { state = n; };
export const rnd = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const range = (a, b) => a + (b - a) * rnd();
export const jit = (a) => (rnd() - 0.5) * 2 * a;
export const pick = (list) => list[Math.floor(rnd() * list.length)];

// color.a: 0 toz, 1 çelik, 1'den büyük kor; eksi sıvalı duvar (-0..-1 dökülen sıva, -1..-2 yağlı boyalı iç duvar)
export const SOOT = [0.020, 0.018, 0.017, 0.5], RUST = [0.105, 0.046, 0.022, 0.25], ASH = [0.15, 0.145, 0.135, 0.05], STEEL = [0.15, 0.155, 0.15, 0.75], BLACK = [0.012, 0.012, 0.013, 0.2],
  CONCRETE = [0.17, 0.165, 0.152, 0.02], TIMBER = [0.085, 0.066, 0.048, 0.1], EARTH = [0.050, 0.038, 0.026, 0.05], WHITE = [0.24, 0.235, 0.215, 0.2];
export const mixed = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k, c[3]];

const n3 = new THREE.Matrix3(), p3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
export const pose = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(p3.set(x, y, z), q4.setFromEuler(e3.set(rx, ry, rz)), one);

export class Soup {
  position = []; normal = []; color = []; index = [];
  add(geo, matrix, color) {
    const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color, base = this.position.length / 3;
    n3.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      p3.fromBufferAttribute(p, i).applyMatrix4(matrix); this.position.push(p3.x, p3.y, p3.z);
      p3.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); this.normal.push(p3.x, p3.y, p3.z);
      if (color) this.color.push(color[0], color[1], color[2], color[3]); else this.color.push(c.getX(i), c.getY(i), c.getZ(i), c.getW(i));
    }
    if (geo.index) for (const i of geo.index.array) this.index.push(base + i); else for (let i = 0; i < p.count; i++) this.index.push(base + i);
    return this;
  }
  box(w, h, d, color, ...at) { return this.add(new THREE.BoxGeometry(w, h, d), pose(...at), color); }
  /** Bükülecek sac için bölünmüş kutu. */
  sheet(w, h, d, color, ...at) { const n = (l) => clamp(Math.round(l / 0.8), 1, 6); return this.add(new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)), pose(...at), color); }
  rod(r, l, color, sides, ...at) { return this.add(new THREE.CylinderGeometry(r, r, l, sides, 1), pose(...at), color); }
  limb(a, b, r0, r1, sides, color) {
    const d = b.clone().sub(a), l = d.length();
    return this.add(new THREE.CylinderGeometry(r1, r0, l, sides, 1, true), new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q4.setFromUnitVectors(UP, d.divideScalar(l)), one), color);
  }
  geometry() {
    const geo = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 4]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
    geo.setIndex(this.index);
    return geo;
  }
}

/** Bina ya da eşya yerel uzayı: çizim ve katı aynı ölçüden çıkar. */
export function createFrame(soup, solids, x, y, z, rot, fine = soup) {
  const base = pose(x, y, z, 0, rot), c = Math.cos(rot), s = Math.sin(rot);
  const F = {
    x, y, z, rot, soup, fine, // fine: yalnız yakından görünen eşya
    at: (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c],
    matrix: (...at) => base.clone().multiply(pose(...at)),
    add(geo, color, ...at) { soup.add(geo, F.matrix(...at), color); return F; },
    box: (w, h, d, color, ...at) => F.add(new THREE.BoxGeometry(w, h, d), color, ...at),
    solid(lx, lz, hw, hd, ry, y0, y1, material, extra) { const [px, pz] = F.at(lx, lz); solids.push({ x: px, z: pz, hw, hd, rot: rot + ry, y0: y + y0, y1: y + y1, material, ...extra }); return F; },
  };
  return F;
}

export const win = (p, w = 1.3, y0 = 0.95, y1 = 2.35, kind = 'empty') => ({ p, w, y0, y1, kind });
export const door = (p, w = 1.35) => ({ p, w, y0: 0, y1: 2.2, kind: 'door' });
export const breach = (p, w = 2, h = 2.3) => ({ p, w, y0: 0, y1: h, kind: 'breach' });

/** Duvar: +z yüzü dışarı bakar. p konumları ve top(p) yerel x ya da z eksenindedir (duvar hangisine yakınsa). Dişli üst kenar, delikler ve katı parçaları aynı listeden kurulur. */
export function wall(F, [x0, z0, x1, z1], { h, t = 0.3, top, holes = [], out, inn = out, base = -0.5, storey = 2.8, solid = 'concrete', soots } = {}) {
  const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0), start = alongX ? x0 : z0, dir = Math.sign(alongX ? x1 - x0 : z1 - z0);
  const height = (s) => (top ? Math.min(h, top(start + dir * s)) : h), own = holes.map((o) => ({ ...o, s0: Math.abs(o.p - start) - o.w / 2, s1: Math.abs(o.p - start) + o.w / 2 })).sort((p, q) => p.s0 - q.s0);
  const lowest = (o) => Math.min(height(o.s0), height((o.s0 + o.s1) / 2), height(o.s1)), notches = own.filter((o) => lowest(o) < o.y1 + 0.3), closed = own.filter((o) => !notches.includes(o));
  const edge = (s) => { const o = notches.find((q) => s > q.s0 && s < q.s1); return o ? Math.min(height(s), Math.max(o.y0, 0) - (o.y0 ? 0 : 0.1)) : height(s); };

  const at = [0, l], uneven = top && [0, 0.2, 0.4, 0.6, 0.8, 1].some((k) => height(k * l) < h);
  if (uneven) for (let s = 0.45; s < l - 0.2; s += range(0.3, 0.75)) at.push(s);
  for (const o of notches) at.push(o.s0 - 0.01, o.s0 + 0.01, o.s1 - 0.01, o.s1 + 0.01);
  const shape = new THREE.Shape(); shape.moveTo(0, base); shape.lineTo(l, base);
  for (const s of at.filter((v) => v >= 0 && v <= l).sort((p, q) => q - p)) { const y = edge(s); shape.lineTo(s, Math.max(base + 0.1, y < h - 0.02 && y > 0.3 ? y + jit(0.2) : y)); }
  for (const o of closed) {
    const hole = new THREE.Path(), w = o.s1 - o.s0, mid = (o.s0 + o.s1) / 2;
    if (o.kind === 'breach') { // top mermisi deliği: tabanı düz, çevresi kırık
      hole.moveTo(o.s0, o.y0); for (const [u, v] of [[-0.56, 0.3], [-0.42, 0.62], [-0.3, 0.86], [-0.05, 0.98], [0.2, 0.88], [0.38, 0.7], [0.54, 0.34]]) hole.lineTo(mid + u * w + jit(0.09), o.y0 + v * (o.y1 - o.y0) + jit(0.09)); hole.lineTo(o.s1, o.y0);
    } else if (o.kind === 'blast') { // patlamayla dökülmüş cephe: köşeleri yenmiş, kenarı dişli
      const n = Math.round(w * 3.2), hh = o.y1 - o.y0, eaten = [range(0.15, 0.5), range(0.15, 0.5)];
      hole.moveTo(o.s0, o.y0);
      for (let k = 0; k <= n; k++) { const u = k / n, side = Math.min(u, 1 - u) * 2, lost = Math.max(0, 1 - side / 0.45) * eaten[u < 0.5 ? 0 : 1]; hole.lineTo(clamp(lerp(o.s0, o.s1, u) + jit(0.14), o.s0, o.s1), o.y1 - hh * lost - rnd() * 0.45); }
      hole.lineTo(o.s1, o.y0); for (let k = n - 1; k > 0; k--) hole.lineTo(lerp(o.s0, o.s1, k / n), o.y0 + rnd() * 0.3);
    } else { const c = 0.05; hole.moveTo(o.s0, o.y0); hole.lineTo(o.s0 + jit(c), lerp(o.y0, o.y1, 0.6)); hole.lineTo(o.s0, o.y1); hole.lineTo(mid + jit(0.2), o.y1 + (rnd() < 0.25 ? range(0.05, 0.2) : 0)); hole.lineTo(o.s1, o.y1); hole.lineTo(o.s1, o.y0); }
    shape.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }), n = geo.attributes.normal, color = new Float32Array(n.count * 4), cut = shade(mixed(out, CONCRETE, 0.3), 0.75);
  cut[3] = 0.02;
  for (let i = 0; i < n.count; i++) color.set(n.getZ(i) > 0.5 ? out : n.getZ(i) < -0.5 ? inn : cut, i * 4);
  geo.setAttribute('color', new THREE.BufferAttribute(color, 4));
  const W = { l, matrix: (s, y, z, ...r) => F.matrix(x0, 0, z0, 0, a).multiply(pose(s, y, z, ...r)), box: (w, hh, d, c, ...p) => { F.soup.add(new THREE.BoxGeometry(w, hh, d), W.matrix(...p), c); return W; } };
  F.soup.add(geo, W.matrix(0, 0, -t / 2));

  if (solid) { // zemin katta her boşluk ayrı parça, üst katlar tek parça
    const marks = [0, l, ...own.filter((o) => o.y0 < 2.4).flatMap((o) => [o.s0, o.s1])], parts = [];
    if (uneven) for (let s = 1.2; s < l; s += 1.2) marks.push(s);
    marks.sort((p, q) => p - q);
    const put = (s0, s1, y0, y1) => {
      if (y1 - y0 < 0.12 || s1 - s0 < 0.05) return;
      const last = parts.findLast((p) => Math.abs(p[1] - s0) < 0.06 && Math.abs(p[2] - y0) < 0.1 && Math.abs(p[3] - y1) < 0.3);
      if (last) { last[1] = s1; last[3] = Math.min(last[3], y1); } else parts.push([s0, s1, y0, y1]);
    };
    for (let i = 1; i < marks.length; i++) {
      const s0 = Math.max(0, marks[i - 1]), s1 = Math.min(l, marks[i]), mid = (s0 + s1) / 2, y = height(mid), low = y > storey + 0.4 ? storey : y, o = own.find((q) => mid > q.s0 && mid < q.s1 && q.y0 < 2.4);
      if (!o) { if (low > 0.42) put(s0, s1, base, low); continue; }
      if (o.y0 > 0.42 && y > 0.42) put(s0, s1, base, Math.min(o.y0, y));
      if (!notches.includes(o)) put(s0, s1, o.y1, low);
    }
    const rise = Math.min(h, Math.max(...marks.map(height)));
    if (rise > storey + 0.4) put(0, l, storey, rise);
    for (const [s0, s1, y0, y1] of parts) { const m = (s0 + s1) / 2 / l; F.solid(lerp(x0, x1, m), lerp(z0, z1, m), (s1 - s0) / 2, t / 2, a, y0, y1, solid); }
  }
  for (const o of closed) dress(W, o, t, soots);
  return W;
}

/** Pencere kalıntısı: sökük doğrama, çakılmış tahta, kör karanlık ya da is. */
function dress(W, o, t, soots) {
  const w = o.s1 - o.s0, h = o.y1 - o.y0, s = (o.s0 + o.s1) / 2, y = (o.y0 + o.y1) / 2, paint = mixed(WHITE, TIMBER, rnd() * 0.7);
  if (o.kind === 'door' && rnd() < 0.7) for (const k of [-1, 1]) W.box(0.07, h, t + 0.05, paint, s + k * (w / 2 - 0.035), y, 0);
  if (o.kind === 'frame') {
    for (const k of [-1, 1]) W.box(0.06, h, 0.07, paint, s + k * (w / 2 - 0.03), y, 0);
    W.box(w, 0.06, 0.07, paint, s, o.y1 - 0.03, 0);
    if (rnd() < 0.6) W.box(0.05, h * range(0.5, 1), 0.05, paint, s + jit(0.1), o.y0 + h * 0.4, 0, 0, 0, jit(0.12));
    if (rnd() < 0.4) W.box(w * 0.5, h * 0.9, 0.04, paint, s - w * 0.4, y, t * 0.75, 0, range(0.7, 1.3)); // dışa açık kanat
  }
  if (o.kind === 'dark' || o.kind === 'frame' && o.y0 > 2.5) W.box(w + 0.1, h + 0.1, 0.02, BLACK, s, y, -t / 2 + 0.03);
  if (o.kind === 'boards') { W.box(w + 0.1, h + 0.1, 0.02, BLACK, s, y, -t / 2 + 0.03); for (let k = 0, n = 5; k < n; k++) if (rnd() < 0.85) W.box(w + range(0.15, 0.4), h / n * 0.85, 0.03, mixed(TIMBER, ASH, rnd() * 0.5), s + jit(0.06), o.y0 + (k + 0.5) * h / n, t / 2 + 0.02, 0, 0, jit(0.07)); }
  if (o.kind === 'burnt') W.box(w + 0.1, h + 0.1, 0.02, BLACK, s, y, -t / 2 + 0.03);
  if (soots && (o.kind === 'burnt' || o.kind !== 'door' && rnd() < 0.16)) soots.push(W.matrix(s + jit(0.2), o.y1 + range(0.5, 0.9), t / 2 + 0.03).scale(p3.set(w * range(1.5, 2.1), range(2.2, 3.4), 1)));
}

/** Kat döşemesi; [x0, x1] arası, uçları kopuk. */
export function slab(F, x0, x1, z0, z1, y, { t = 0.22, torn = [0, 0], color = CONCRETE, solid = true } = {}) {
  const shape = new THREE.Shape(), side = (x, za, zb, rag) => { const n = rag ? 7 : 1; for (let i = 0; i <= n; i++) shape[shape.curves.length || i ? 'lineTo' : 'moveTo'](x + (rag ? jit(rag) : 0), -lerp(za, zb, i / n)); };
  side(x0, z0, z1, torn[0]); side(x1, z1, z0, torn[1]); shape.closePath();
  F.add(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }).rotateX(-PI / 2), color, 0, y, 0);
  if (solid) F.solid((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0, y, y + t, 'concrete');
}

const CHIP = new THREE.BoxGeometry(1, 1, 1); CHIP.setIndex([...CHIP.index.array].filter((_, i) => i < 18 || i > 23)); // görünmeyen alt yüz yok
/** Kırık beton, tuğla ve tahta saçıntısı; groundY'ye oturur. */
export function rubble(soup, groundY, x, z, rx, rz, rot, count, big = 0.5, tones = [CONCRETE, CONCRETE, ASH, [0.10, 0.045, 0.032, 0], [0.13, 0.115, 0.095, 0]]) {
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < count; i++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()), lx = Math.cos(a) * r * rx, lz = Math.sin(a) * r * rz, px = x + lx * c + lz * s, pz = z - lx * s + lz * c, size = big * (0.25 + 0.75 * rnd() ** 2.2);
    soup.add(CHIP, pose(px, groundY(px, pz) + size * 0.12, pz, jit(0.5), rnd() * TAU, jit(0.5)).scale(p3.set(size * range(0.8, 1.7), size * range(0.25, 0.7), size * range(0.6, 1.1))), shade(pick(tones), range(0.4, 0.95)));
  }
}

/** Moloz yığını: kabuk, üstünde parçalar, içinde tek katı. */
const DOME = new THREE.SphereGeometry(1, 11, 5, 0, TAU, 0, PI / 2);
export function mound(soup, fine, solids, groundY, x, z, hw, hd, rot, h, { tone = mixed(CONCRETE, EARTH, 0.45), chunks = 16, big = 0.7, material = 'concrete' } = {}) {
  const geo = DOME.clone(), p = geo.attributes.position, y = groundY(x, z), seed = rnd() * 9, pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1.18 * (1 + 0.13 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2)), up = p.getY(i);
    const rough = 1 + 0.16 * Math.sin(p.getX(i) * 7 + p.getZ(i) * 11 + up * 9 + seed);
    p.setXYZ(i, pow(p.getX(i), 0.7) * hw * k * rough, up ? h * (up ** 0.7) * (0.9 + 0.2 * Math.sin(p.getX(i) * 13 + p.getZ(i) * 9 + seed * 3)) : -0.35, pow(p.getZ(i), 0.7) * hd * k * rough);
  }
  const facets = geo.toNonIndexed(), color = [];
  facets.computeVertexNormals();
  for (let i = 0; i < facets.attributes.position.count; i += 3) { const own = shade(tone, range(0.6, 0.95)); own[3] = -2.5; color.push(...own, ...own, ...own); }
  facets.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  soup.add(facets, pose(x, y, z, 0, rot));
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < chunks; i++) {
    const lx = jit(1), lz = jit(1), top = h * (1 - 0.55 * Math.max(Math.abs(lx), Math.abs(lz)) ** 2.5), size = big * range(0.35, 1), px = x + lx * hw * c + lz * hd * s, pz = z - lx * hw * s + lz * hd * c;
    fine.add(CHIP, pose(px, y + top - size * 0.1, pz, jit(0.7), rnd() * TAU, jit(0.7)).scale(p3.set(size * range(0.6, 1.5), size * range(0.22, 0.6), size * range(0.4, 0.9))), shade(pick([CONCRETE, ASH, [0.10, 0.045, 0.032, 0], [0.075, 0.036, 0.027, 0], TIMBER]), range(0.4, 0.85)));
  }
  if (solids) solids.push({ x, z, hw, hd, rot, y0: y - 0.4, y1: y + h * 0.95, material });
}

// --- enkaz ---
/** Yanık sac: bükülür, renk is, pas ve kül arasında gezer; glow > 0 ise dipte kor kalır. */
function burnt(soup, bend, glow = 0) {
  const geo = soup.geometry(), p = geo.attributes.position, c = geo.attributes.color, s = rnd() * 9;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = bend * Math.min(1, 0.2 + y * 0.7);
    const rust = clamp(0.5 + 0.9 * Math.sin(x * 1.9 + s) * Math.sin(y * 3.1 + z * 2.3 + s), 0, 1), ash = clamp(Math.sin(x * 1.1 - z * 1.7 + s * 2) * 1.4 - 0.7 + y * 0.12, 0, 0.7);
    const tone = mixed(mixed([c.getX(i), c.getY(i), c.getZ(i), c.getW(i)], RUST, rust * 0.75), ASH, ash * 0.6);
    c.setXYZW(i, tone[0], tone[1], tone[2], glow && y < 0.75 && Math.sin(x * 2.3 + s) > 0.45 ? 1 + glow : tone[3]);
    p.setXYZ(i, x + k * Math.sin(y * 3.4 + z * 2 + s), Math.max(-0.02, y - k * (0.55 + 0.55 * Math.sin(x * 1.8 + z * 2.4 + s))), z + k * Math.sin(x * 2.3 + y * 1.9 + s + 4));
  }
  geo.computeVertexNormals();
  return geo;
}
const wheel = (s, x, y, z, r, bare) => { s.rod(r * 0.62, 0.2, RUST, 7, x, y, z, PI / 2); if (!bare) s.add(new THREE.TorusGeometry(r * 0.8, r * 0.26, 4, 9), pose(x, y, z), BLACK); };

/** Sivil araba kabuğu; burnu +x'te. */
export function carWreck(van, glow = 0) {
  const s = new Soup(), y0 = 0.2, L = 2.1, W = 0.84, top = van ? 1.42 : 1.12, body = new THREE.Shape();
  body.moveTo(-L, y0 + 0.08); body.lineTo(-L, 0.62); body.lineTo(-L + 0.06, 0.72); body.lineTo(van ? -L + 0.1 : -1.35, 0.76); body.lineTo(0.95, 0.76); body.lineTo(1.95, 0.62); body.lineTo(L, 0.5); body.lineTo(L, y0 + 0.05);
  body.lineTo(1.72, y0); body.absarc(1.32, y0, 0.37, 0, PI, false); body.lineTo(-0.92, y0); body.absarc(-1.3, y0, 0.37, 0, PI, false); body.closePath();
  const paint = pick([[0.07, 0.075, 0.08, 0.5], [0.1, 0.09, 0.075, 0.5], [0.05, 0.06, 0.055, 0.5], SOOT]);
  s.add(new THREE.ExtrudeGeometry(body, { depth: W * 2, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -W), pose(0, 0, 0), paint);
  s.sheet(1.5, 0.02, 1.4, BLACK, -0.3, 0.775, 0);
  const back = van ? -1.95 : -1.2, rear = van ? -1.98 : -1.62;
  for (const z of [-0.74, 0.74]) {
    const post = (x0, x1, y1) => { const l = Math.hypot(x1 - x0, y1 - 0.74); s.box(0.07, l, 0.06, paint, (x0 + x1) / 2, (0.74 + y1) / 2, z * 0.97, 0, 0, -Math.atan2(x1 - x0, y1 - 0.74)); };
    post(1.0, 0.42, top); post(-0.32, -0.32, top); post(rear, back, top); if (van) post(-1.15, -1.15, top);
  }
  s.sheet(0.52 - back, 0.04, 1.46, paint, (0.42 + back) / 2, top + 0.02, 0);
  s.box(0.09, 0.42, 1.2, SOOT, -0.35, 0.9, 0); s.box(0.09, 0.38, 0.44, SOOT, 0.25, 0.88, 0.36);
  s.sheet(1.0, 0.03, 1.5, paint, 1.5, 0.80 + (rnd() < 0.5 ? 0.18 : 0), 0, 0, 0, rnd() < 0.5 ? 0.32 : -0.16);
  for (const x of [1.32, -1.3]) for (const z of [-0.72, 0.72]) wheel(s, x, 0.26, z, 0.31, rnd() < 0.6);
  return burnt(s, 0.09, glow);
}
export function busWreck(glow = 0) {
  const s = new Soup(), L = 4.4;
  for (const z of [-1.2, 1.2]) {
    s.sheet(L * 2, 0.75, 0.05, mixed(SOOT, ASH, 0.3), 0, 0.85, z); s.sheet(L * 2, 0.24, 0.05, SOOT, 0, 2.42, z);
    for (let i = 0; i <= 7; i++) s.box(0.09, 1.2, 0.07, SOOT, -L + 0.05 + i * (L * 2 - 0.1) / 7, 1.8, z);
    for (const x of [2.9, -2.6]) wheel(s, x, 0.4, z * 0.88, 0.45, rnd() < 0.5);
  }
  s.sheet(L * 2, 0.05, 2.35, SOOT, 0, 2.58, 0); s.sheet(L * 2, 0.06, 2.3, SOOT, 0, 0.55, 0); s.sheet(0.06, 0.8, 2.4, SOOT, L, 0.9, 0); s.sheet(0.06, 2, 2.4, SOOT, -L, 1.5, 0); s.sheet(0.07, 0.25, 2.4, SOOT, L, 2.42, 0);
  for (let i = 0; i < 6; i++) for (const z of [-0.65, 0.65]) s.box(0.08, 0.7, 0.8, SOOT, -3.5 + i * 1.1, 1.1, z, 0, 0, 0.15);
  return burnt(s, 0.17, glow);
}
/** Vurulmuş zırhlı: kulesi kaymış, paleti çözülmüş; burnu +x'te. */
export function tankWreck(glow = 0, turreted = true) {
  const s = new Soup(), hull = new THREE.Shape([[-3.1, 0.75], [-2.9, 1.25], [2.0, 1.25], [3.2, 0.8], [2.6, 0.45], [-2.7, 0.45]].map(([x, y]) => new THREE.Vector2(x, y))), green = [0.042, 0.045, 0.032, 0.4];
  s.add(new THREE.ExtrudeGeometry(hull, { depth: 2.2, bevelEnabled: false }).translate(0, 0, -1.1), pose(0, 0, 0), green);
  for (const z of [-1.4, 1.4]) {
    s.box(5.9, 0.05, 0.62, green, -0.1, 1.12, z, 0, 0, jit(0.03)); s.box(3.4, 0.42, 0.04, green, 0.5, 0.92, z * 1.21, jit(0.1), 0, jit(0.04));
    for (let i = 0; i < 6; i++) if (rnd() < 0.9) s.rod(0.37, 0.4, RUST, 9, -2.3 + i * 0.88, 0.38, z, PI / 2);
    s.box(5.2, 0.05, 0.5, SOOT, -0.2, 0.04, z);
  }
  if (turreted) {
    const turret = new THREE.CylinderGeometry(0.85, 1.25, 0.62, 9).scale(1.15, 1, 1);
    s.add(turret, pose(-0.5, 1.5, 0.35, 0.18, 0.5, 0.12), green); s.rod(0.075, 4.2, SOOT, 7, 2.0, 1.5, -1.0, 0, 0.5, PI / 2 + 0.13); s.rod(0.3, 0.18, SOOT, 8, -0.7, 1.86, 0.5, 0.5);
  } else s.rod(0.98, 0.06, BLACK, 10, -0.5, 1.27, 0); // kule yuvası
  for (let i = 0; i < 7; i++) s.box(0.5, 0.06, 0.3, RUST, 3.3 + i * 0.27, 0.05, 1.45 + jit(0.12), 0, jit(0.4));
  return burnt(s, 0.03, glow);
}

/** Yanmış ağaç: dalları kırık, tepesi kopuk. */
export function tree(soup, x, y, z, size, lean, depth = 4) {
  const grow = (from, dir, len, radius, left) => {
    const to = from.clone().addScaledVector(dir, len), tip = radius * (left ? 0.66 : 0.15);
    soup.limb(from, to, radius, tip, left > 1 ? 6 : 3, [0.022, 0.019, 0.016, 0.2]);
    if (!left) return;
    for (let i = 0, kids = left > 3 ? 3 : 2 + (rnd() < 0.5); i < kids; i++) {
      const wild = i ? 0.95 : 0.35, next = dir.clone().add(new THREE.Vector3(jit(wild), range(-0.1, 0.3), jit(wild))).normalize();
      grow(i ? from.clone().lerp(to, range(0.55, 0.95)) : to, next, len * range(0.55, 0.85), tip * (i ? 0.6 : 0.95), left - 1);
    }
  };
  grow(new THREE.Vector3(x, y - 0.2, z), new THREE.Vector3(jit(lean), 1, jit(lean)).normalize(), size * 0.36, size * 0.032, depth);
}

export function rockGeometry(detail = 0) {
  const geo = new THREE.IcosahedronGeometry(0.5, detail), p = geo.attributes.position, d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); d.multiplyScalar(1 + 0.32 * Math.sin(d.x * 9 + 1) * Math.sin(d.y * 11) + 0.2 * Math.sin(d.z * 13)); p.setXYZ(i, d.x, d.y, d.z); }
  geo.computeVertexNormals();
  return geo;
}
/** Ot öbeği; saz için blades çok, spread dar. */
export function tuftGeometry(blades = 7, spread = 0.6) {
  const position = [], index = [];
  for (let i = 0; i < blades; i++) {
    const a = rnd() * TAU, s = range(0.25, 1) * spread, h = range(0.45, 1), w = 0.02, ox = jit(0.12), oz = jit(0.12), c = Math.cos(a), d = Math.sin(a), b = position.length / 3;
    position.push(ox - d * w, 0, oz + c * w, ox + d * w, 0, oz - c * w, ox + c * s * 0.35 - d * w * 0.7, h * 0.7, oz + d * s * 0.35 + c * w * 0.7, ox + c * s * 0.35 + d * w * 0.7, h * 0.7, oz + d * s * 0.35 - c * w * 0.7, ox + c * s, h * range(0.6, 1), oz + d * s);
    index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}
export function bagGeometry() {
  const geo = new THREE.SphereGeometry(1, 7, 4), p = geo.attributes.position, pow = (n, e) => Math.sign(n) * Math.abs(n) ** e, color = [];
  for (let i = 0; i < p.count; i++) {
    const x = pow(p.getX(i), 0.42), y = pow(p.getY(i), 0.6), z = pow(p.getZ(i), 0.5), pinch = 1 - 0.22 * Math.abs(x) ** 5, k = lerp(0.12, 1.15, clamp((y * 0.5 + 0.5) / 0.85, 0, 1));
    p.setXYZ(i, x * 0.5, y * 0.5 * pinch - 0.07 * (1 - x * x) * (1 - y), z * 0.5 * pinch); color.push(k, k, k);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geo;
}

// --- dokular ---
function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
export const woodTexture = () => canvasTexture(512, 128, (g, w, h) => {
  g.fillStyle = '#a39a8c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const y = rnd() * h; g.strokeStyle = rnd() < 0.7 ? `rgba(30,24,18,${range(0.08, 0.4)})` : `rgba(215,205,190,${range(0.05, 0.22)})`; g.lineWidth = range(0.5, 2.2);
    g.beginPath(); g.moveTo(rnd() * w * 0.7 - 40, y); g.bezierCurveTo(w * 0.35, y + jit(5), w * 0.65, y + jit(5), w * range(0.5, 1.1), y + jit(4)); g.stroke();
  }
});
export const burlapTexture = () => canvasTexture(256, 128, (g, w, h) => {
  g.fillStyle = '#9a927e'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) { g.fillStyle = `rgba(${rnd() < 0.5 ? '35,30,22' : '205,196,172'},${range(0.05, 0.3)})`; g.fillRect(x, y, ((x + y) / 3) % 2 ? 3 : 2, 2); }
  g.strokeStyle = 'rgba(30,24,16,.8)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(w * 0.93, 0); g.lineTo(w * 0.93, h); g.stroke();
});
/** Asfalt verisi: R çakıl, G çatlak, B yama ve yağ. */
export const asphaltTexture = () => canvasTexture(512, 512, (g, S) => {
  const img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { img.data[i * 4] = 70 + rnd() * 110; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 700; i++) { const x = rnd() * S, y = rnd() * S, k = Math.floor(range(20, 90)); g.fillStyle = `rgb(${k},0,0)`; g.beginPath(); g.arc(x, y, range(0.8, 2.6), 0, TAU); g.fill(); }
  const walk = (x, y, a, steps, width, branch) => {
    const pts = [[x, y]];
    for (let i = 0; i < steps; i++) { a += jit(0.75); x += Math.cos(a) * 9; y += Math.sin(a) * 9; pts.push([x, y]); if (branch && rnd() < 0.12) walk(x, y, a + (rnd() < 0.5 ? 1 : -1) * range(0.7, 1.4), Math.floor(steps * 0.3), width * 0.6, false); }
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) { g.save(); g.translate(ox, oy); g.lineJoin = 'round'; for (const [w, k] of [[width * 3, 60], [width, 195]]) { g.strokeStyle = `rgb(0,${k},0)`; g.lineWidth = w; g.beginPath(); pts.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](px, py)); g.stroke(); } g.restore(); }
  };
  for (let i = 0; i < 6; i++) walk(rnd() * S, rnd() * S, rnd() * TAU, 42, range(1.2, 2.6), true);
  for (let i = 0; i < 26; i++) walk(S * 0.3 + jit(70), S * 0.6 + jit(70), rnd() * TAU, 4, 1.3, false);
  for (let i = 0; i < 9; i++) { const x = range(60, S - 60), y = range(60, S - 60), r = range(16, 58), grad = g.createRadialGradient(x, y, 0, x, y, r); grad.addColorStop(0, 'rgb(0,0,150)'); grad.addColorStop(1, 'rgb(0,0,0)'); g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2); }
}, false);

// --- malzemeler ---
/** Malzemenin üstüne kod ekler; before: parçadan önce girecek kod. */
export function extend(material, uniforms, pars, before) {
  const base = material.onBeforeCompile, key = material.customProgramCacheKey() + pars + Object.values(before).join('');
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${pars}`);
    for (const [chunk, code] of Object.entries(before)) shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, `${code}\n#include <${chunk}>`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

export const FIRES = 7;
// Yangının çevreye vurduğu ışık; ışık sayısı değişmesin diye gerçek ışık değil.
export const FIRELIGHT = /* glsl */`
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
export const WORLD_NORMAL = 'inverseTransformDirection(normal, viewMatrix)';

/** Bina, enkaz ve molozun tek malzemesi: kir, akıntı izi, dökülen sıvanın altında tuğla, kor. */
export function hardMaterial(uTime, uFires) {
  return extend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), { uTime, uNoise: { value: noiseTexture }, uFires, uLamp: mood.uLamp }, `uniform sampler2D uNoise;\nuniform float uTime, uLamp;\n${FIRELIGHT}`, {
    roughnessmap_fragment: /* glsl */`
      vec3 gp = vFogWorld;
      vec3 flatN = inverseTransformDirection(normalize(vNormal), viewMatrix); // türevden gelen normal uzak koordinatta tuğlayı titretir
      vec2 lay = abs(flatN.y) > 0.7 ? gp.xz : vec2(gp.x + gp.z * 0.8, gp.y + gp.z * 0.3); // yatay yüzde kir çizgi çizgi uzamasın
      vec4 dirtA = texture2D(uNoise, lay * 0.33), dirtB = texture2D(uNoise, abs(flatN.y) > 0.7 ? gp.zx * 1.45 : vec2(gp.x - gp.z, gp.y * 0.8 - gp.x * 0.2) * 1.45);
      float gloss = clamp(vColor.a, 0.0, 1.0), stain = 1.0;
      vec3 crumb = vec3(0.0);
      if (vColor.a < -2.0) { // moloz: her parça ayrı renk ve eğim
        vec3 q = gp * 6.7 + (dirtA.rga - 0.5) * 3.4 + (dirtB.gbr - 0.5) * 1.2, own = floor(q), f = abs(fract(q) - 0.5);
        vec3 h = fract(sin(vec3(dot(own, vec3(12.9, 78.2, 37.7)), dot(own, vec3(39.3, 11.1, 83.1)), dot(own, vec3(73.1, 52.2, 9.7)))) * 43758.5);
        float seen = smoothstep(1.1, 0.3, max(fwidth(q.x), max(fwidth(q.y), fwidth(q.z))));
        vec3 piece = mix(diffuseColor.rgb, vec3(0.092, 0.045, 0.033), step(0.84, h.x) * step(0.06, diffuseColor.g)) * (0.5 + 0.9 * h.y);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.8, piece * (1.0 - 0.5 * smoothstep(0.30, 0.5, max(f.x, max(f.y, f.z)))), seen);
        crumb = (h - 0.5) * 1.1 * seen;
      } else if (vColor.a < -0.01) {
        stain = 0.4;
        vec2 wall = vec2(dot(gp.xz, normalize(vec2(-flatN.z, flatN.x) + 1e-5)), gp.y);
        vec4 large = texture2D(uNoise, wall * vec2(0.075, 0.09) + 0.13);
        float inside = step(vColor.a, -1.0), bare = fract(-vColor.a), peel = large.r * 0.62 + dirtA.a * 0.25 + dirtB.r * 0.13 + 0.10 * smoothstep(1.6, 0.0, gp.y);
        float line = 0.68 - 0.26 * bare, brick = smoothstep(line, line + 0.012, peel);
        // Yağlı boyalı alt yarı: terk edilmiş okul ve apartman girişi
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.034, 0.050, 0.044), inside * smoothstep(1.66, 1.65, gp.y + 0.03 * dirtB.r) * step(0.0, gp.y));
        vec2 course = wall / vec2(0.27, 0.088); course.x += 0.5 * mod(floor(course.y), 2.0);
        vec2 cell = fract(course), soft = min(fwidth(course) * 1.2, vec2(0.5));
        float mortar = max(1.0 - smoothstep(0.06, 0.06 + soft.x, cell.x), 1.0 - smoothstep(0.14, 0.14 + soft.y, cell.y));
        mortar = mix(mortar, 0.2, smoothstep(0.3, 0.9, soft.y * 2.0));
        float tone = fract(sin(dot(floor(course), vec2(12.99, 78.23))) * 43758.5);
        vec3 clay = mix(mix(vec3(0.090, 0.046, 0.034), vec3(0.052, 0.031, 0.026), tone), vec3(0.105, 0.100, 0.090), mortar) * mix(1.0, 0.45, inside);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.45 * smoothstep(line - 0.02, line, peel)), clay, brick);
        diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.9, 0.0, gp.y) * smoothstep(-0.6, 0.0, gp.y); // zeminden emilen nem ve sıçrayan çamur
      }
      diffuseColor.rgb *= mix(1.0, mix(0.5, 1.25, smoothstep(0.30, 0.68, dirtA.r * 0.55 + dirtB.a * 0.45)), stain);
      diffuseColor.rgb *= 1.0 - 0.45 * mix(0.5, 1.0, step(0.9, stain)) * smoothstep(0.75, 0.35, abs(flatN.y)) * smoothstep(0.52, 0.66, texture2D(uNoise, vec2(gp.x + gp.z, gp.y * 0.18) * 0.9).r); // akıntı izi`,
    metalnessmap_fragment: 'roughnessFactor = clamp(mix(0.95, 0.5, gloss) - 0.25 * smoothstep(0.42, 0.62, dirtB.r) * gloss, 0.34, 1.0);',
    clearcoat_normal_fragment_begin: 'normal = normalize(normal + (viewMatrix * vec4(crumb, 0.0)).xyz + (viewMatrix * vec4(dirtB.g - 0.5, dirtB.b - 0.5, dirtA.g - 0.5, 0.0)).xyz * mix(0.5, 0.28, gloss));',
    lights_fragment_begin: 'material.specularF90 = mix(0.15, 0.4, gloss);', // arkadan gelen ay isi griye boyamasın
    emissivemap_fragment: /* glsl */`
      float lamp = step(1.01, vColor.a) * step(vColor.a, 1.2); // perdenin ardındaki sönük, sakin ışık
      // Sokak lambası: gündüz sönük cam, gece göz kırpan ampul
      float bulb = lamp * step(1.15, vColor.a), own = gp.x * 0.13 + gp.z * 0.09;
      float alive = smoothstep(-0.5, -0.3, 0.8 * sin(own * 7.0) + sin(uTime * 0.7 + own * 9.0) * 0.6 + 0.6 * sin(uTime * 19.0 + own * 5.0) * sin(uTime * 1.9 + own * 3.0));
      diffuseColor.rgb *= 1.0 - 0.7 * bulb * (1.0 - uLamp);
      lamp -= bulb;
      totalEmissiveRadiance += bulb * uLamp * alive * vec3(1.5, 0.78, 0.30);
      float hot = (1.0 - lamp - bulb) * max(vColor.a - 1.0, 0.0) * smoothstep(0.42, 0.60, dirtB.r + 0.06 * sin(uTime * 1.7 + gp.x * 3.0));
      totalEmissiveRadiance += lamp * vec3(0.060, 0.026, 0.008) * (0.6 + dirtA.r) * (0.92 + 0.08 * sin(uTime * 5.3) * sin(uTime * 2.1)) + hot * vec3(1.5, 0.26, 0.03) + firelight(vFogWorld, ${WORLD_NORMAL}) * (diffuseColor.rgb + 0.004) * vec3(5.0, 1.75, 0.42);`,
  });
}

/** Perde ve çamaşır: rüzgârda alttan salınır. color.a salınım payı. */
export function clothMaterial(uTime) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      float gustAt = uTime * 1.1 + position.x * 0.7 + position.z * 0.9;
      transformed += vec3(0.8, 0.15, 0.6) * color.a * (0.16 + 0.12 * sin(gustAt) + 0.07 * sin(gustAt * 2.7 + position.y * 3.0));`);
  };
  material.customProgramCacheKey = () => 'ruin-cloth';
  return material;
}

/** Kameraya dönük dikey şeritler (alev, duman) tek çizimde: [x, y, z, en, boy, güç]. */
const plumeMaterial = (material, uTime, lean, code) => {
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
};
function plumes(group, list, material, order) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), material, list.length), m = new THREE.Matrix4(), tint = new THREE.Color();
  list.forEach(([x, y, z, w, h, k], i) => { mesh.setMatrixAt(i, m.makeScale(w, h, 1).setPosition(x, y, z)); mesh.setColorAt(i, tint.setScalar(k)); });
  mesh.frustumCulled = false; mesh.renderOrder = order;
  group.add(mesh);
}
export const addSmoke = (group, list, uTime) => plumes(group, list, plumeMaterial(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), uTime, '0.28', /* glsl */`
  vec2 sp = vPlume.xy;
  float puff = texture2D(uNoise, vec2(sp.x * 0.35 + vPlume.z, sp.y * 0.8 - uTime * 0.035)).r * 0.6 + texture2D(uNoise, vec2(sp.x * 0.9 - vPlume.z, sp.y * 2.1 - uTime * 0.09)).a * 0.4;
  float body = 1.0 - abs(sp.x * 2.0 - 1.0) / (0.28 + 0.72 * sp.y);
  diffuseColor.a = vColor.x * smoothstep(0.0, 0.75, body + (puff - 0.5) * 1.7) * smoothstep(0.0, 0.05, sp.y) * pow(max(1.0 - sp.y, 0.0), 0.8);
  diffuseColor.rgb = vec3(0.020, 0.019, 0.018) * (0.6 + 1.4 * puff);`), 2);
export const addFlames = (group, list, uTime) => plumes(group, list, plumeMaterial(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), uTime, '0.05', /* glsl */`
  vec2 fp = vPlume.xy;
  float lick = texture2D(uNoise, vec2(fp.x * 0.30 + vPlume.z, fp.y * 0.34 - uTime * 0.42)).r * 0.6 + texture2D(uNoise, vec2(fp.x * 0.8 - vPlume.z, fp.y * 0.8 - uTime * 0.95)).a * 0.4;
  float body = 1.0 - abs(fp.x * 2.0 - 1.0) * (0.9 + 1.5 * fp.y) - 0.75 * fp.y + (lick - 0.5) * 3.2;
  diffuseColor.rgb = vColor.xxx * mix(vec3(0.75, 0.11, 0.012), vec3(2.3, 0.95, 0.24), smoothstep(0.45, 1.25, body)) * smoothstep(0.12, 0.6, body) * smoothstep(0.0, 0.1, fp.y) * smoothstep(1.0, 0.7, fp.y);
  diffuseColor.a = 1.0;`), 3);

/** Pencere üstü is ve duvardaki yanık izi: hepsi tek çizim. */
export function addSoot(group, matrices) {
  const material = new THREE.MeshStandardMaterial({ color: 0x060505, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: noiseTexture };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStain;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStain = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise;\nvarying vec2 vStain;').replace('#include <alphamap_fragment>', /* glsl */`
      float lap = texture2D(uNoise, vFogWorld.xy * 0.21 + vFogWorld.zy * 0.13).r;
      vec2 sq = vStain * 2.0 - 1.0;
      diffuseColor.a = 0.92 * smoothstep(0.95, 0.15, length(vec2(sq.x * (1.15 - 0.35 * vStain.y), sq.y * (sq.y > -0.35 ? 0.8 : 1.35))) + (lap - 0.5) * 1.3);`);
  };
  material.customProgramCacheKey = () => 'ruin-soot';
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.frustumCulled = false; mesh.renderOrder = 1;
  group.add(mesh);
}
