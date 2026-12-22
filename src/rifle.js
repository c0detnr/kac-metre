// Tüfek modelleri ve askerle ortak geometri kurucu.
// Silah uzayı: +x namlu, y=0 namlu ekseni, x=0 dipçik tabanı.
import * as THREE from 'three';

const fract = (x) => x - Math.floor(x);
const hash = (x, y, z) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
const ease = (t) => t * t * (3 - 2 * t);
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const u = ease(x - i), v = ease(y - j), w = ease(z - k);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dy, dz) => l(hash(i, j + dy, k + dz), hash(i + 1, j + dy, k + dz), u);
  return l(l(c(0, 0), c(1, 0), v), l(c(0, 1), c(1, 1), v), w);
}

const TILE = 0.35; // dokunun metre cinsinden tekrarı
const _c = new THREE.Color();
const _p = new THREE.Vector3();

/** Parçaları tek, kemik ağırlıklı geometride toplar. Renk alfası pürüzlülüktür. */
export class Mesher {
  /** detail < 1: uzaktan görünen asker için daha az kenar, pahsız kutular. */
  constructor(detail = 1) {
    this.detail = detail;
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.si = []; this.sw = []; this.idx = [];
  }

  // o: { bone | skin(p) → [a, b, wb], color, rough, tint(p, color) }
  add(geo, o) {
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
    const base = this.pos.length / 3;
    for (let i = 0; i < P.count; i++) {
      _p.fromBufferAttribute(P, i);
      this.pos.push(_p.x, _p.y, _p.z);
      this.nor.push(N.getX(i), N.getY(i), N.getZ(i));
      if (geo.userData.keepUv) this.uv.push(U.getX(i), U.getY(i));
      else this.uv.push((_p.x + _p.z) / TILE, (_p.y + _p.z * 0.5) / TILE);
      const [a, b, w] = geo.userData.skin ? geo.userData.skin[i] : o.skin ? o.skin(_p) : [o.bone, o.bone, 0];
      this.si.push(a, b, 0, 0);
      this.sw.push(1 - w, w, 0, 0);
      _c.set(geo.userData.colors?.[i] ?? o.color);
      o.tint?.(_p, _c);
      const d = 0.82 + 0.36 * noise(_p.x * 14 + 9, _p.y * 14, _p.z * 14); // kir
      this.col.push(_c.r * d, _c.g * d, _c.b * d, o.rough ?? 1);
    }
    if (geo.index) for (const i of geo.index.array) this.idx.push(base + i);
    else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    geo.dispose();
    return this;
  }

  /**
   * Kesit halkalarından gövde. Halka: [t, ca, cb, ra, rb, w2, renk]
   * axis y → a=x, b=z · axis x → a=y, b=z · axis z → a=x, b=y
   */
  loft(o) {
    const { axis = 'y', rings, sq = 2, wr = 0, jag = 0, warp, flat, bones, capA = true, capB = true } = o;
    const n = Math.max(5, Math.round((o.n ?? 10) * this.detail));
    const pos = [], uv = [], idx = [], skin = [], colors = [];
    const W = n + 1;
    const put = (t, a, b) => (axis === 'y' ? pos.push(a, t, b) : axis === 'x' ? pos.push(t, a, b) : pos.push(a, b, t));
    const rep = Math.max(1, Math.round((Math.PI * (rings[1][3] + rings[1][4])) / TILE));
    const meta = (r) => { skin.push(bones ? [bones[0], bones[1] ?? bones[0], r[5] ?? 0] : null); colors.push(r[6] ?? o.color); };
    for (const r of rings) {
      for (let j = 0; j < W; j++) {
        const th = ((j % n) / n) * Math.PI * 2 + (flat ? Math.PI / n : 0), c = Math.cos(th), s = Math.sin(th);
        let ra = Math.sign(c) * Math.abs(c) ** (2 / sq) * r[3], rb = Math.sign(s) * Math.abs(s) ** (2 / sq) * r[4];
        let t = r[0];
        if (wr) { // kumaş kıvrımı
          const q = noise(c * 2.2 + 5, t * 26, s * 2.2 + r[2] * 40) + 0.6 * noise(c * 4 + 9, t * 60 + c * 3, s * 4);
          const k = 1 + wr * (q - 0.8); ra *= k; rb *= k;
        }
        if (jag) t += (hash(j % n, r[0] * 91, r[2] * 13) - 0.5) * jag;
        put(t, r[1] + ra, r[2] + rb);
        uv.push((j / n) * rep, r[0] / TILE);
        meta(r);
      }
    }
    const m = rings.length, flip = (axis !== 'y') !== (rings[m - 1][0] < rings[0][0]);
    const tri = (a, b, c) => (flip ? idx.push(a, c, b) : idx.push(a, b, c));
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) {
      const a = i * W + j, b = a + W;
      tri(a, b, a + 1); tri(b, b + 1, a + 1);
    }
    const cap = (i, first) => {
      const r = rings[i], c = pos.length / 3;
      put(r[0], r[1], r[2]); uv.push(0.5, r[0] / TILE); meta(r);
      for (let j = 0; j < n; j++) first ? tri(c, i * W + j, i * W + j + 1) : tri(c, i * W + j + 1, i * W + j);
    };
    if (capA) cap(0, true);
    if (capB) cap(m - 1, false);
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    if (warp) {
      const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { warp(_p.fromBufferAttribute(P, i)); P.setXYZ(i, _p.x, _p.y, _p.z); }
    }
    if (flat) {
      const order = g.index.array;
      g = g.toNonIndexed();
      if (bones) g.userData.skin = Array.from(order, (i) => skin[i]);
      g.userData.colors = Array.from(order, (i) => colors[i]);
      g.computeVertexNormals();
    } else {
      if (bones) g.userData.skin = skin;
      g.userData.colors = colors;
      g.userData.keepUv = true;
      g.computeVertexNormals();
      const N = g.attributes.normal; // doku dikişinde normal kırılmasın
      for (let i = 0; i < m; i++) {
        const a = i * W, b = a + n;
        _p.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
        N.setXYZ(a, _p.x, _p.y, _p.z); N.setXYZ(b, _p.x, _p.y, _p.z);
      }
    }
    return this.add(g, o);
  }

  /** Pahlı kutu: merkez + yarım ölçüler. */
  box(x, y, z, hx, hy, hz, o) {
    return this.prism([[x - hx, y - hy], [x + hx, y - hy], [x + hx, y + hy], [x - hx, y + hy]], z, hz, { bevel: Math.min(0.006, Math.min(hx, hy, hz) * 0.35), ...o });
  }

  /** Yan profil (x,y) → z kalınlığı. */
  prism(points, z, hz, o) {
    const bevel = this.detail < 1 ? 0 : o.bevel ?? Math.min(0.004, hz * 0.4);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
      depth: Math.max(0.0005, 2 * (hz - bevel)), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1,
    });
    g.translate(0, 0, z - hz + bevel);
    return this.add(g, o);
  }

  tube(x0, x1, y, r, o) {
    return this.loft({ axis: 'x', n: 8, rings: [[x0, y, 0, r, r], [x1, y, 0, r, r]], flat: true, ...o });
  }

  build() {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
    g.setAttribute('position', new F(this.pos, 3));
    g.setAttribute('normal', new F(this.nor, 3));
    g.setAttribute('uv', new F(this.uv, 2));
    g.setAttribute('color', new F(this.col, 4));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new F(this.sw, 4));
    g.setIndex(this.idx);
    return g;
  }
}

// Üstü dişli ray profili
function rail(x0, x1, y, h, up = 1) {
  const pts = [[x0, y]], step = 0.024;
  for (let x = x0; x + step <= x1 + 1e-6; x += step) {
    pts.push([x, y + h * up], [x + step * 0.55, y + h * up], [x + step * 0.55, y + h * 0.45 * up], [x + step, y + h * 0.45 * up]);
  }
  pts.push([x1, y]);
  return pts;
}

const STEEL = '#22252a', BLACK = '#191b1d', POLY = '#26282a', WOOD = '#4a3020', TAN = '#3b382f';

// Tutma noktaları silah uzayında. mag: şarjörün yuvadaki üst noktası; hold: elin şarjöre göre yeri; pull: çıkarma yolu.
// dy, dz: omuza göre ek kayma. drops: boş şarjör yere düşer. loaded false: mühimmat yalnız doldururken görünür.
const BASE = { hold: [0.012, -0.10, 0], pull: [0, -0.17, 0], dy: 0, dz: 0, drops: true, loaded: true, recoil: 1 };
export const RIFLES = {
  m416: {
    ...BASE, length: 0.83, grip: [0.292, -0.085, 0], fore: [0.555, -0.062, 0], mag: [0.432, -0.05, 0], bolt: [0.39, 0.0, -0.035],
    muzzle: [0.83, 0, 0], ejector: [0.41, 0.012, 0.03], magLength: 0.19,
  },
  ak: {
    ...BASE, length: 0.97, grip: [0.30, -0.09, 0], fore: [0.565, -0.03, 0], mag: [0.43, -0.035, 0], bolt: [0.42, 0.012, 0.035],
    muzzle: [0.97, 0, 0], ejector: [0.43, 0.02, 0.03], magLength: 0.21,
  },
  mg: {
    ...BASE, length: 1.06, grip: [0.30, -0.10, 0], fore: [0.56, -0.05, 0], mag: [0.42, -0.05, 0], bolt: [0.40, 0.03, 0.04],
    muzzle: [1.06, 0, 0], ejector: [0.42, 0.0, 0.035], hold: [0, -0.13, -0.02], recoil: 0.8,
  },
  shotgun: {
    ...BASE, length: 0.98, grip: [0.29, -0.075, 0], fore: [0.56, -0.045, 0], mag: [0.42, -0.045, 0], bolt: [0.56, -0.045, 0],
    muzzle: [0.98, 0, 0], ejector: [0.41, 0.005, 0.03], hold: [0, -0.015, 0], pull: [0, -0.12, 0], drops: false, loaded: false, recoil: 2.2,
  },
  launcher: {
    ...BASE, length: 0.72, grip: [0.20, -0.13, 0], fore: [0.38, -0.12, 0], mag: [0.62, 0, 0], bolt: [0.38, -0.12, 0],
    muzzle: [0.72, 0, 0], ejector: [-0.42, 0, 0], hold: [0.10, -0.03, 0], pull: [0.22, 0, 0], dy: 0.05, dz: 0.03, drops: false, recoil: 1.6,
  },
};

/** Silahı `bone`, şarjörü `mags` kemiklerine yazar (şarjör kendi üst noktası orijinde). */
export function buildRifle(m, kind, bone, mags) {
  const S = { bone, color: STEEL, rough: 0.42 }, B = { bone, color: BLACK, rough: 0.55 }, P = { bone, color: POLY, rough: 0.72 };
  const W = { bone, color: WOOD, rough: 0.7 };
  if (kind === 'm416') {
    // Teleskopik dipçik: boru üstünde kayan üçgen gövde
    m.tube(0.03, 0.29, 0.002, 0.0145, S);
    m.prism([[0, 0.022], [0.012, 0.03], [0.15, 0.024], [0.158, -0.004], [0.13, -0.02], [0.075, -0.034], [0.03, -0.098], [0.004, -0.102]], 0, 0.019, P);
    m.prism([[-0.008, 0.026], [0.003, 0.028], [0.006, -0.105], [-0.006, -0.108]], 0, 0.021, B);
    // Gövde: alt, üst, şarjör yuvası, tetik korkuluğu
    m.prism([[0.262, 0.03], [0.475, 0.03], [0.475, -0.012], [0.265, -0.012]], 0, 0.02, S);
    m.prism([[0.265, -0.008], [0.47, -0.008], [0.467, -0.078], [0.402, -0.074], [0.392, -0.044], [0.29, -0.046]], 0, 0.0175, B);
    m.prism([[0.325, -0.044], [0.332, -0.044], [0.338, -0.068], [0.392, -0.068], [0.396, -0.062], [0.396, -0.075], [0.332, -0.075]], 0, 0.008, B);
    m.box(0.357, -0.054, 0, 0.003, 0.011, 0.003, S);
    m.prism([[0.292, -0.04], [0.328, -0.044], [0.306, -0.145], [0.262, -0.137], [0.276, -0.09]], 0, 0.015, P);
    m.box(0.425, 0.012, 0.02, 0.03, 0.008, 0.002, { bone, color: '#3a3d40', rough: 0.3 }); // kovan atma kapağı
    m.box(0.268, 0.024, 0, 0.012, 0.005, 0.026, S);
    // Dört yüzü raylı el kundağı
    m.loft({ axis: 'x', n: 8, sq: 3.2, flat: true, rings: [[0.475, 0.003, 0, 0.027, 0.024], [0.70, 0.003, 0, 0.027, 0.024]], ...S });
    m.prism(rail(0.27, 0.70, 0.028, 0.012), 0, 0.0105, { ...B, bevel: 0 });
    m.prism(rail(0.485, 0.70, -0.022, 0.011, -1), 0, 0.0105, { ...B, bevel: 0 });
    for (const z of [-0.027, 0.027]) for (let x = 0.492; x < 0.695; x += 0.034) m.box(x, 0.003, z, 0.008, 0.0105, 0.0055, { ...B, bevel: 0 });
    // Kısa namlu, gaz bloğu, alev gizleyen
    m.tube(0.70, 0.79, 0, 0.0095, S);
    m.box(0.712, 0.006, 0, 0.012, 0.018, 0.012, S);
    m.loft({ axis: 'x', n: 8, flat: true, rings: [[0.782, 0, 0, 0.012, 0.012], [0.79, 0, 0, 0.0145, 0.0145], [0.825, 0, 0, 0.0145, 0.0145], [0.83, 0, 0, 0.011, 0.011]], ...B });
    // Ön kabza (kısa) ve optik
    m.loft({ n: 8, rings: [[-0.03, 0.60, 0, 0.014, 0.014], [-0.055, 0.60, 0, 0.0125, 0.0125], [-0.10, 0.596, 0, 0.0145, 0.0145]], ...P });
    m.box(0.385, 0.046, 0, 0.038, 0.007, 0.016, B);
    m.prism([[0.345, 0.05], [0.425, 0.05], [0.425, 0.092], [0.412, 0.1], [0.36, 0.1], [0.345, 0.082]], 0, 0.021, B);
    m.box(0.427, 0.077, 0, 0.0015, 0.015, 0.015, { bone, color: '#39525a', rough: 0.12 });
    m.box(0.343, 0.074, 0, 0.0015, 0.012, 0.015, { bone, color: '#22303a', rough: 0.12 });
    m.box(0.682, 0.052, 0, 0.005, 0.014, 0.006, B);
    m.box(0.285, 0.05, 0, 0.005, 0.012, 0.008, B);
  } else if (kind === 'mg') {
    // Şeritli makineli: dolu dipçik, iri gövde, delikli namlu kılıfı, katlı iki ayak
    m.prism([[0, 0.03], [0.05, 0.036], [0.24, 0.03], [0.24, -0.03], [0.12, -0.04], [0.02, -0.105], [0, -0.105]], 0, 0.021, P);
    m.prism([[0.235, 0.035], [0.55, 0.035], [0.55, -0.045], [0.25, -0.05]], 0, 0.027, S);
    m.prism([[0.33, 0.034], [0.345, 0.056], [0.50, 0.056], [0.515, 0.034]], 0, 0.03, B);
    m.prism([[0.292, -0.045], [0.33, -0.045], [0.31, -0.15], [0.272, -0.142]], 0, 0.016, P);
    m.prism([[0.33, -0.048], [0.336, -0.048], [0.342, -0.074], [0.385, -0.074], [0.388, -0.048], [0.394, -0.048], [0.39, -0.081], [0.336, -0.081]], 0, 0.007, S);
    m.loft({ axis: 'x', n: 8, flat: true, rings: [[0.55, 0.002, 0, 0.026, 0.026], [0.80, 0.002, 0, 0.024, 0.024]], ...S });
    for (let x = 0.58; x < 0.79; x += 0.045) for (const z of [-0.025, 0.025]) m.box(x, 0.004, z, 0.013, 0.008, 0.003, { ...B, bevel: 0 });
    m.prism([[0.50, -0.032], [0.64, -0.026], [0.64, -0.05], [0.50, -0.058]], 0, 0.022, P);
    m.tube(0.80, 1.02, 0, 0.0115, S);
    m.tube(1.01, 1.06, 0, 0.017, B);
    m.tube(0.62, 0.88, -0.034, 0.007, S); // gaz borusu
    for (const z of [-0.02, 0.02]) m.prism([[0.84, -0.02], [0.852, -0.02], [0.60, -0.066], [0.585, -0.066]], z, 0.005, S);
    m.prism([[0.52, 0.034], [0.53, 0.082], [0.64, 0.088], [0.64, 0.076], [0.545, 0.07], [0.535, 0.034]], 0, 0.009, B); // taşıma kolu
    m.prism([[0.93, 0], [0.955, 0], [0.948, 0.056], [0.938, 0.056]], 0, 0.006, S);
    for (const b of mags) {
      m.box(0, -0.075, -0.012, 0.062, 0.075, 0.042, { bone: b, color: TAN, rough: 0.75 });
      m.box(0, 0.012, -0.035, 0.028, 0.022, 0.012, { bone: b, color: '#5b4a2a', rough: 0.4 }); // şerit
    }
    return;
  } else if (kind === 'shotgun') {
    m.prism([[0, 0.012], [0.23, 0.026], [0.25, -0.03], [0.17, -0.05], [0.012, -0.12], [0, -0.118]], 0, 0.02, W);
    m.prism([[-0.012, 0.012], [0.001, 0.012], [0.004, -0.12], [-0.01, -0.12]], 0, 0.021, B);
    m.prism([[0.24, 0.028], [0.47, 0.028], [0.48, 0.016], [0.48, -0.036], [0.27, -0.036], [0.24, -0.02]], 0, 0.0195, S);
    m.prism([[0.262, -0.02], [0.312, -0.034], [0.285, -0.12], [0.24, -0.105]], 0, 0.016, W);
    m.prism([[0.32, -0.034], [0.327, -0.034], [0.332, -0.06], [0.382, -0.06], [0.386, -0.034], [0.392, -0.034], [0.388, -0.067], [0.327, -0.067]], 0, 0.006, S);
    m.tube(0.47, 0.98, 0.006, 0.0125, S);
    m.tube(0.47, 0.90, -0.026, 0.0125, S);
    m.box(0.885, -0.01, 0, 0.01, 0.026, 0.012, S);
    m.box(0.97, 0.022, 0, 0.004, 0.006, 0.003, B);
    m.loft({ axis: 'x', n: 8, flat: true, rings: [[0.48, -0.027, 0, 0.022, 0.022], [0.50, -0.027, 0, 0.026, 0.025], [0.63, -0.027, 0, 0.026, 0.025], [0.65, -0.027, 0, 0.021, 0.021]], ...W });
    for (const b of mags) m.tube(-0.03, 0.03, 0, 0.010, { bone: b, color: '#5a1e16', rough: 0.6 });
    return;
  } else if (kind === 'launcher') {
    // Omuzdan atılan boru: arkada huni, önde takılı roket
    const G = { bone, color: '#3d4035', rough: 0.65 };
    m.loft({ axis: 'x', n: 12, rings: [[-0.42, 0, 0, 0.050, 0.050], [-0.40, 0, 0, 0.052, 0.052], [-0.32, 0, 0, 0.026, 0.026], [-0.20, 0, 0, 0.026, 0.026], [-0.18, 0, 0, 0.036, 0.036], [0.08, 0, 0, 0.036, 0.036], [0.10, 0, 0, 0.026, 0.026], [0.62, 0, 0, 0.026, 0.026], [0.63, 0, 0, 0.031, 0.031], [0.65, 0, 0, 0.031, 0.031]], ...G });
    m.loft({ axis: 'x', n: 10, rings: [[-0.12, 0, 0, 0.04, 0.04], [-0.11, 0, 0, 0.043, 0.043], [0.03, 0, 0, 0.043, 0.043], [0.04, 0, 0, 0.04, 0.04]], ...W });
    m.box(0.27, -0.038, 0, 0.13, 0.016, 0.014, S);
    m.prism([[0.19, -0.05], [0.226, -0.05], [0.212, -0.175], [0.172, -0.168]], 0, 0.015, P);
    m.prism([[0.365, -0.05], [0.40, -0.05], [0.395, -0.165], [0.362, -0.165]], 0, 0.014, W);
    m.prism([[0.226, -0.05], [0.234, -0.05], [0.238, -0.078], [0.285, -0.078], [0.288, -0.085], [0.23, -0.085]], 0, 0.006, S);
    m.box(0.25, 0.055, -0.03, 0.05, 0.022, 0.018, B);
    m.box(0.52, 0.045, 0, 0.004, 0.022, 0.004, B);
    for (const b of mags) m.loft({ axis: 'x', n: 10, bone: b, color: '#4a4c3a', rough: 0.6, rings: [[-0.05, 0, 0, 0.018, 0.018], [0.03, 0, 0, 0.022, 0.022], [0.09, 0, 0, 0.045, 0.045], [0.16, 0, 0, 0.047, 0.047], [0.27, 0, 0, 0.018, 0.018, 0, '#2c2d28'], [0.30, 0, 0, 0.012, 0.012, 0, '#2c2d28']] });
    return;
  } else {
    // Uzun, ahşap kundaklı, optiksiz: M416'dan uzaktan ayrılsın
    m.prism([[0, -0.03], [0.24, 0.012], [0.25, -0.032], [0.2, -0.045], [0.012, -0.148], [0, -0.145]], 0, 0.019, W);
    m.prism([[-0.006, -0.028], [0.002, -0.028], [0.006, -0.148], [-0.004, -0.15]], 0, 0.02, S);
    m.prism([[0.235, 0.012], [0.26, 0.034], [0.46, 0.036], [0.50, 0.024], [0.50, -0.035], [0.245, -0.038]], 0, 0.0185, S);
    m.prism([[0.292, -0.036], [0.325, -0.036], [0.305, -0.135], [0.268, -0.128]], 0, 0.014, W);
    m.prism([[0.325, -0.036], [0.332, -0.036], [0.338, -0.066], [0.39, -0.066], [0.394, -0.036], [0.40, -0.036], [0.398, -0.073], [0.332, -0.073]], 0, 0.006, S);
    m.box(0.357, -0.05, 0, 0.003, 0.012, 0.003, S);
    m.box(0.40, 0.012, 0.024, 0.006, 0.005, 0.012, S);
    m.loft({ axis: 'x', n: 8, flat: true, rings: [[0.50, -0.008, 0, 0.022, 0.021], [0.54, -0.01, 0, 0.026, 0.024], [0.66, -0.006, 0, 0.021, 0.02]], ...W });
    m.loft({ axis: 'x', n: 6, flat: true, rings: [[0.50, 0.03, 0, 0.012, 0.014], [0.67, 0.028, 0, 0.012, 0.013]], ...W });
    m.tube(0.67, 0.76, 0.026, 0.0085, S);
    m.tube(0.64, 0.95, 0, 0.0085, S);
    m.prism([[0.74, -0.012], [0.775, -0.012], [0.775, 0.012], [0.762, 0.036], [0.742, 0.036]], 0, 0.009, S);
    m.prism([[0.875, -0.012], [0.9, -0.012], [0.894, 0.05], [0.888, 0.062], [0.884, 0.05]], 0, 0.007, S);
    m.box(0.49, 0.044, 0, 0.018, 0.007, 0.009, S);
    m.loft({ axis: 'x', n: 8, flat: true, rings: [[0.925, 0, 0, 0.0125, 0.0125], [0.97, 0, 0, 0.0135, 0.0135]], ...B });
  }
  const west = kind === 'm416', L = RIFLES[kind].magLength, bend = west ? 0.03 : 0.062, hw = west ? 0.029 : 0.027;
  for (const b of mags) {
    const rings = [];
    for (let i = 0; i <= 4; i++) { const t = i / 4; rings.push([0.02 - t * L, bend * t * t, 0, hw * 1.15, 0.0125 * 1.2]); }
    m.loft({ rings, n: 8, sq: 4, flat: true, bone: b, color: west ? TAN : '#2b2320', rough: 0.6 });
    m.box(bend, 0.018 - L, 0, hw + 0.003, 0.005, 0.0135, { bone: b, color: BLACK, rough: 0.6 });
  }
}
