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
    this.offset = null; // [x, y, z]: eklenen parçaya kayma (sabit takılı şarjör)
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.si = []; this.sw = []; this.idx = [];
  }

  // o: { bone | skin(p) → [a, b, wb], color, rough, tint(p, color) }
  add(geo, o) {
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
    const base = this.pos.length / 3;
    for (let i = 0; i < P.count; i++) {
      _p.fromBufferAttribute(P, i);
      if (this.offset) this.pos.push(_p.x + this.offset[0], _p.y + this.offset[1], _p.z + this.offset[2]);
      else this.pos.push(_p.x, _p.y, _p.z);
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

  /** Yan profil (x,y) → z kalınlığı. o.hole: profilde açılan pencere. */
  prism(points, z, hz, o) {
    const bevel = this.detail < 1 ? 0 : o.bevel ?? Math.min(0.004, hz * 0.4);
    const flat = (list) => list.map(([x, y]) => new THREE.Vector2(x, y)), shape = new THREE.Shape(flat(points));
    if (o.hole) shape.holes.push(new THREE.Path(flat(o.hole)));
    const g = new THREE.ExtrudeGeometry(shape, {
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
// seat: nişangâhın rayda oturduğu nokta.
// flat, mid, tilt: sırtta asılıyken yarı kalınlık, çantanın ortasına gelen nokta ve eğim.
// dy, dz: omuza göre ek kayma. drops: boş şarjör yere düşer. loaded false: mühimmat yalnız doldururken görünür.
const BASE = { hold: [0.012, -0.10, 0], pull: [0, -0.17, 0], dy: 0, dz: 0, drops: true, loaded: true, recoil: 1, flat: 0.03, mid: 0.42, tilt: 0.5, ties: [0.24, 0.60], seat: null };
export const RIFLES = {
  m416: {
    ...BASE, length: 0.83, grip: [0.292, -0.085, 0], fore: [0.555, -0.062, 0], mag: [0.432, -0.05, 0], bolt: [0.39, 0.0, -0.035],
    muzzle: [0.83, 0, 0], ejector: [0.41, 0.012, 0.03], magLength: 0.19, seat: [0.385, 0.040, 0],
  },
  ak: {
    ...BASE, length: 0.97, grip: [0.30, -0.09, 0], fore: [0.565, -0.03, 0], mag: [0.43, -0.035, 0], bolt: [0.42, 0.012, 0.035],
    muzzle: [0.97, 0, 0], ejector: [0.43, 0.02, 0.03], magLength: 0.21,
  },
  aug: {
    ...BASE, length: 0.79, grip: [0.385, -0.095, 0], fore: [0.592, -0.075, 0], mag: [0.205, -0.045, 0], bolt: [0.45, 0.035, -0.035],
    muzzle: [0.79, 0, 0], ejector: [0.21, 0.01, 0.03], magLength: 0.20, recoil: 0.85, mid: 0.38, ties: [0.30, 0.53], seat: [0.395, 0.052, 0],
  },
  sniper: {
    ...BASE, length: 1.14, grip: [0.295, -0.085, 0], fore: [0.60, -0.045, 0], mag: [0.445, -0.045, 0], bolt: [0.375, 0.004, 0.05],
    muzzle: [1.14, 0, 0], ejector: [0.43, 0.02, 0.03], hold: [0, -0.065, 0], recoil: 2, flat: 0.034, mid: 0.50, tilt: 0.47, ties: [0.22, 0.68], seat: [0.405, 0.034, 0],
  },
  mg: {
    ...BASE, length: 1.06, grip: [0.30, -0.10, 0], fore: [0.56, -0.05, 0], mag: [0.42, -0.05, 0], bolt: [0.40, 0.03, 0.04],
    muzzle: [1.06, 0, 0], ejector: [0.42, 0.0, 0.035], hold: [0, -0.13, -0.02], recoil: 0.8, flat: 0.055, mid: 0.50, tilt: 0.47, ties: [0.22, 0.70], seat: [0.425, 0.066, 0],
  },
  shotgun: {
    ...BASE, length: 0.98, grip: [0.29, -0.075, 0], fore: [0.56, -0.045, 0], mag: [0.42, -0.045, 0], bolt: [0.56, -0.045, 0],
    muzzle: [0.98, 0, 0], ejector: [0.41, 0.005, 0.03], hold: [0, -0.015, 0], pull: [0, -0.12, 0], drops: false, loaded: false, recoil: 2.2, flat: 0.027, mid: 0.46, ties: [0.22, 0.72], seat: [0.36, 0.038, 0],
  },
  launcher: {
    ...BASE, length: 0.72, grip: [0.20, -0.13, 0], fore: [0.38, -0.12, 0], mag: [0.62, 0, 0], bolt: [0.38, -0.12, 0],
    muzzle: [0.72, 0, 0], ejector: [-0.42, 0, 0], hold: [0.10, -0.03, 0], pull: [0.22, 0, 0], dy: 0.05, dz: 0.03, drops: false, recoil: 1.6, flat: 0.054, mid: 0.24, tilt: 0.58, ties: [-0.24, 0.45], seat: [0.29, 0.046, 0],
  },
};

// Hareketli parçanın hedefleri: kemik numarası ya da { bone, at } (silaha sabit, at kadar kaymış)
function* onto(m, list) {
  for (const t of list) { m.offset = t.at ?? null; yield t.bone ?? t; }
  m.offset = null;
}

/** Silahı `bone`, şarjörü `mags`, sürgü kolunu `bolt` hedefine yazar (şarjör ve sürgü kendi noktası orijinde). */
export function buildRifle(m, kind, bone, mags, bolt = { bone, at: RIFLES[kind].bolt }) {
  buildGun(m, kind, bone, bolt);
  for (const b of onto(m, mags)) buildMag(m, kind, b);
}

function buildGun(m, kind, bone, bolt) {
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
  } else if (kind === 'aug') {
    // Bullpup: şarjör kabzanın arkasında, gövde tek parça zeytin polimer
    const O = { bone, color: '#4b5140', rough: 0.7 };
    m.prism([[0.004, 0.022], [0.03, 0.036], [0.20, 0.046], [0.42, 0.04], [0.50, 0.026], [0.50, -0.022], [0.455, -0.036], [0.345, -0.042], [0.28, -0.052], [0.13, -0.054], [0.085, -0.07], [0.03, -0.118], [0.004, -0.12]], 0, 0.0225, { ...O, bevel: 0.007 });
    m.prism([[-0.006, 0.024], [0.006, 0.026], [0.006, -0.122], [-0.004, -0.124]], 0, 0.021, B);
    m.box(0.215, 0.014, 0.0225, 0.04, 0.012, 0.002, { bone, color: '#24272a', rough: 0.35 });
    // Kabza ve bütün eli saran korkuluk
    m.prism([[0.368, -0.036], [0.412, -0.036], [0.398, -0.09], [0.386, -0.15], [0.342, -0.146], [0.36, -0.09]], 0, 0.0165, O);
    m.prism([[0.345, -0.148], [0.39, -0.153], [0.475, -0.122], [0.512, -0.028], [0.497, -0.026], [0.464, -0.111], [0.388, -0.139], [0.35, -0.136]], 0, 0.010, O);
    m.prism([[0.425, -0.035], [0.433, -0.035], [0.428, -0.068], [0.42, -0.066]], 0, 0.004, B);
    // Namlu, gaz bloğu, öne eğik ön kabza, alev gizleyen
    m.loft({ axis: 'x', n: 10, flat: true, rings: [[0.50, 0, 0, 0.022, 0.018], [0.56, 0, 0, 0.018, 0.016]], ...S });
    m.tube(0.55, 0.745, 0, 0.0105, S);
    m.box(0.585, 0.006, 0, 0.022, 0.024, 0.0125, S);
    m.loft({ n: 8, rings: [[-0.012, 0.578, 0, 0.013, 0.012], [-0.05, 0.588, 0, 0.014, 0.0135], [-0.10, 0.603, 0, 0.0155, 0.014], [-0.128, 0.611, 0, 0.0165, 0.0145]], ...O });
    m.loft({ axis: 'x', n: 8, flat: true, rings: [[0.735, 0, 0, 0.0115, 0.0115], [0.745, 0, 0, 0.0145, 0.0145], [0.785, 0, 0, 0.0145, 0.0145], [0.79, 0, 0, 0.011, 0.011]], ...B });
    return;
  } else if (kind === 'sniper') {
    // Sürgülü: yanaklıklı koyu yeşil kundak, uzun ağır namlu, büyük dürbün, katlı çatal ayak
    const O = { bone, color: '#41463a', rough: 0.75 };
    m.prism([[0.004, 0.006], [0.05, 0.012], [0.22, 0.004], [0.275, -0.012], [0.56, -0.012], [0.74, -0.012], [0.75, -0.024], [0.74, -0.038], [0.50, -0.05], [0.345, -0.046], [0.325, -0.06], [0.318, -0.135], [0.272, -0.13], [0.268, -0.075], [0.235, -0.062], [0.17, -0.062], [0.03, -0.115], [0.004, -0.118]], 0, 0.023, { ...O, bevel: 0.007 });
    m.prism([[0.08, 0.006], [0.085, 0.032], [0.21, 0.032], [0.225, 0.002]], 0, 0.017, { ...O, bevel: 0.006 }); // yanaklık
    m.prism([[-0.012, 0.008], [0.005, 0.01], [0.005, -0.12], [-0.01, -0.12]], 0, 0.021, B);
    m.prism([[0.34, -0.046], [0.347, -0.046], [0.352, -0.07], [0.398, -0.07], [0.402, -0.046], [0.408, -0.046], [0.404, -0.077], [0.347, -0.077]], 0, 0.006, S);
    m.tube(0.27, 0.58, 0.004, 0.0185, S);
    m.box(0.43, 0.01, 0.0165, 0.035, 0.009, 0.003, { bone, color: '#55595c', rough: 0.28 });
    m.loft({ axis: 'x', n: 10, flat: true, rings: [[0.58, 0, 0, 0.0165, 0.0165], [0.72, 0, 0, 0.0125, 0.0125], [1.07, 0, 0, 0.0105, 0.0105]], ...S });
    m.loft({ axis: 'x', n: 8, flat: true, rings: [[1.06, 0, 0, 0.013, 0.013], [1.07, 0, 0, 0.0175, 0.016], [1.135, 0, 0, 0.0175, 0.016], [1.14, 0, 0, 0.012, 0.012]], ...B });
    // Çatal ayak: namlu altında öne yatık
    m.box(0.725, -0.044, 0, 0.018, 0.009, 0.026, S);
    for (const z of [-0.026, 0.026]) {
      m.prism([[0.715, -0.044], [0.735, -0.038], [0.955, -0.088], [0.95, -0.101]], z, 0.0055, S);
      m.box(0.957, -0.096, z, 0.011, 0.008, 0.008, B);
    }
    for (const b of onto(m, [bolt])) { // sürgü kolu ve topuzu
      m.loft({ axis: 'z', n: 8, bone: b, color: '#8b8d8c', rough: 0.25, rings: [[-0.035, 0, 0, 0.0065, 0.0065], [-0.005, 0, -0.006, 0.0055, 0.0055], [0.004, 0, -0.012, 0.011, 0.011], [0.018, 0, -0.016, 0.0115, 0.0115], [0.024, 0, -0.018, 0.006, 0.006]] });
      m.tube(-0.085, 0.02, 0, 0.0125, { bone: b, color: '#8b8d8c', rough: 0.25, warp: (p) => { p.z -= 0.05; } });
    }
    return;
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
    return;
  } else if (kind === 'launcher') {
    // RPG-7: arkada huni, ortada ahşap ısı kılıfı, çift kabza, önde konik başlıklı roket
    const G = { bone, color: '#43473a', rough: 0.55 }, HW = { bone, color: '#4c3524', rough: 0.6 };
    m.loft({ axis: 'x', n: 14, capA: false, rings: [[-0.36, 0, 0, 0.012, 0.012, 0, '#0c0c0b'], [-0.42, 0, 0, 0.050, 0.050, 0, '#1a1a18'], [-0.422, 0, 0, 0.054, 0.054], [-0.40, 0, 0, 0.053, 0.053], [-0.315, 0, 0, 0.027, 0.027], [-0.19, 0, 0, 0.026, 0.026], [0.62, 0, 0, 0.024, 0.024], [0.625, 0, 0, 0.030, 0.030], [0.65, 0, 0, 0.030, 0.030]], ...G });
    m.loft({ axis: 'x', n: 14, rings: [[-0.20, 0, 0, 0.031, 0.031], [-0.185, 0, 0, 0.041, 0.041], [-0.06, 0, 0, 0.045, 0.045], [0.07, 0, 0, 0.044, 0.044], [0.13, 0, 0, 0.040, 0.040], [0.14, 0, 0, 0.030, 0.030]], ...HW });
    for (const x of [-0.165, 0.105]) m.loft({ axis: 'x', n: 12, rings: [[x - 0.009, 0, 0, 0.043, 0.043], [x - 0.008, 0, 0, 0.047, 0.047], [x + 0.008, 0, 0, 0.047, 0.047], [x + 0.009, 0, 0, 0.043, 0.043]], ...S });
    m.box(0.28, -0.036, 0, 0.12, 0.015, 0.013, S);
    m.prism([[0.19, -0.046], [0.226, -0.046], [0.212, -0.175], [0.172, -0.168]], 0, 0.015, HW);
    m.prism([[0.362, -0.046], [0.40, -0.046], [0.396, -0.165], [0.36, -0.165]], 0, 0.0145, HW);
    m.prism([[0.226, -0.05], [0.234, -0.05], [0.238, -0.078], [0.285, -0.078], [0.288, -0.085], [0.23, -0.085]], 0, 0.006, S);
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
}

// Pencereli şarjörün yan profili: orta çizgi curve(t), iki yanında ön ve arka kenar.
const strip = (curve, back, front, t0, t1, n = 6) => {
  const side = (dx) => Array.from({ length: n + 1 }, (_, i) => { const [x, y] = curve(t0 + (t1 - t0) * i / n); return [x + dx, y]; });
  return [...side(back), ...side(front).reverse()];
};
const curved = (bend, L) => (t) => [bend * t * t, 0.02 - t * L];
const column = (curve, L, y0, step, z) => (i) => { const y = y0 - i * step; return [curve((0.02 - y) / L)[0], y, i % 2 ? z : -z]; };
const M416 = curved(0.03, 0.19), AUG = curved(0.026, 0.20);
/**
 * Oyuncunun içini görebildiği besleme. at(i): i. fişeğin yeri (şarjör, pompalıda silah uzayı); 0 yuvaya en yakın olandır, n kadar fişekte
 * takipçi at(n)'dedir. Makinelinin kutusu alttan dolar, takipçisi yoktur. center: bakılan orta nokta · grip: elin alttan tuttuğu yer.
 */
export const FEEDS = {
  m416: {
    n: 30, r: 0.0046, l: 0.056, at: column(M416, 0.19, 0.014, 0.0052, 0.0048), follower: [0.024, 0.0035, 0.0095],
    outline: strip(M416, -0.0334, 0.0334, 0.05, 1), hole: strip(M416, -0.017, 0.024, 0.1, 0.93), half: 0.015, color: TAN, base: [0.03, -0.172],
    pane: '#8f9a94', center: [0.012, -0.075, 0], grip: [0.028, -0.178, 0],
  },
  aug: {
    n: 30, r: 0.0046, l: 0.056, at: column(AUG, 0.20, 0.014, 0.0054, 0.0048), follower: [0.024, 0.0035, 0.0095],
    outline: strip(AUG, -0.032, 0.032, 0.05, 1), hole: strip(AUG, -0.025, 0.025, 0.09, 0.93), half: 0.0145, color: '#594e38', base: [0.026, -0.182],
    pane: '#a08a5c', center: [0.010, -0.08, 0], grip: [0.024, -0.188, 0],
  },
  sniper: {
    n: 5, r: 0.0058, l: 0.058, at: (i) => [0, 0.011 - i * 0.0118, 0], follower: [0.025, 0.0035, 0.008],
    outline: [[-0.034, 0.008], [0.034, 0.008], [0.034, -0.062], [-0.03, -0.056]], hole: [[-0.025, 0.002], [0.026, 0.002], [0.026, -0.053], [-0.023, -0.049]], half: 0.0135, color: BLACK,
    pane: '#8f9a94', center: [0, -0.024, 0], grip: [0, -0.088, 0],
  },
  mg: {
    n: 90, r: 0.0043, l: 0.05, at: (i) => { const k = i % 6; return [k % 2 ? 0.0265 : -0.0265, -0.1365 + Math.floor(i / 6) * 0.0086, -0.012 + [0.031, -0.031, 0][k >> 1]]; },
    outline: [[-0.062, 0], [0.062, 0], [0.062, -0.15], [-0.062, -0.15]], hole: [[-0.054, -0.008], [0.054, -0.008], [0.054, -0.142], [-0.054, -0.142]], half: 0.042, z: -0.012, color: TAN,
    pane: '#8f9a94', center: [0, -0.075, -0.012], grip: [0, -0.158, -0.012],
  },
  // Pompalı: fişekler namlu altındaki boruda, kundağın önünde
  shotgun: { n: 8, r: 0.0138, l: 0.026, at: (i) => [0.669 + i * 0.0272, -0.026, 0], follower: [0.004, 0.0138, 0.0138], onGun: true, center: [0.74, -0.02, 0] },
  launcher: { n: 1, center: [0.70, 0, 0] }, // roketin kendisi görünür
};

/** Tek fişek (ortası orijinde), takipçi ve pencere; olmayan null. */
export function buildFeed(kind) {
  const { r, l, follower, hole, half, z = 0, onGun } = FEEDS[kind], h = l / 2, bone = 0;
  const part = (on, build) => { if (!on) return null; const m = new Mesher(); build(m); return m.build(); };
  const pale = { bone, color: '#c9c4a6', rough: 1.08 }, copper = '#9a5a34', hull = '#7d2c20'; // rough > 1: gece de seçilen hafif parıltı
  return {
    round: part(r, (m) => m.loft({
      axis: 'x', n: 8, bone, color: '#94682a', rough: 1.06,
      rings: onGun ? [[-h, 0, 0, r, r], [-h * 0.45, 0, 0, r, r], [-h * 0.44, 0, 0, r * 0.96, r * 0.96, 0, hull], [h, 0, 0, r * 0.96, r * 0.96, 0, hull]]
        : [[-h, 0, 0, r, r], [h * 0.42, 0, 0, r, r], [h * 0.55, 0, 0, r * 0.62, r * 0.62], [h * 0.56, 0, 0, r * 0.58, r * 0.58, 0, copper], [h, 0, 0, r * 0.15, r * 0.15, 0, copper]],
    })),
    follower: part(follower, (m) => (onGun ? m.tube(-follower[0], follower[0], 0, follower[1], pale) : m.box(0, 0, 0, ...follower, pale))),
    pane: part(hole, (m) => m.prism(hole, z, half - 0.0012, { bone, color: '#fff', bevel: 0 })),
  };
}

/** Şarjör, besleme kutusu, fişek ya da roket; yuvadaki üst noktası orijinde. clear: içi görünen pencereli hâli (FEEDS). */
export function buildMag(m, kind, b, clear = false) {
  if (clear) {
    const { outline, hole, half, z = 0, color, base } = FEEDS[kind];
    m.prism(outline, z, half, { bone: b, color, rough: 0.6, hole, bevel: 0.0015 });
    if (base) m.box(...base, 0, 0.034, 0.005, half + 0.0015, { bone: b, color: BLACK, rough: 0.6 });
  } else if (kind === 'aug') {
    // Yarı saydam şarjör: açık kehribar plastik içinde koyu fişek sırası
    const SH = { flat: true, n: 8, sq: 4, rough: 0.22 }, L = RIFLES.aug.magLength;
    const rings = [], core = [];
    for (let i = 0; i <= 5; i++) { const t = i / 5, y = 0.02 - t * L, x = 0.026 * t * t; rings.push([y, x, 0, 0.032, 0.0145, 0, i % 2 ? '#655a42' : '#594e38']); core.push([y - 0.004, x - 0.004, 0, 0.019, 0.0155]); }
    m.loft({ ...SH, rings, bone: b, color: '#655a42' });
    m.loft({ ...SH, rings: core, bone: b, color: '#3f3018', rough: 0.3 });
    m.box(0.026, 0.018 - L, 0, 0.034, 0.006, 0.016, { bone: b, color: '#4c4330', rough: 0.4 });
  } else if (kind === 'sniper') {
    m.prism([[-0.034, 0.02], [0.034, 0.02], [0.034, -0.062], [-0.03, -0.056]], 0, 0.0135, { bone: b, color: BLACK, rough: 0.6 });
  } else if (kind === 'mg') {
    m.box(0, -0.075, -0.012, 0.062, 0.075, 0.042, { bone: b, color: TAN, rough: 0.75 });
    m.box(0, 0.012, -0.035, 0.028, 0.022, 0.012, { bone: b, color: '#5b4a2a', rough: 0.4 }); // şerit
  } else if (kind === 'shotgun') {
    m.tube(-0.03, 0.03, 0, 0.010, { bone: b, color: '#5a1e16', rough: 0.6 });
  } else if (kind === 'launcher') {
    m.loft({ axis: 'x', n: 14, bone: b, color: '#50553a', rough: 0.6, rings: [[-0.05, 0, 0, 0.018, 0.018, 0, '#3a3c2e'], [0.045, 0, 0, 0.0185, 0.0185, 0, '#3a3c2e'], [0.06, 0, 0, 0.026, 0.026], [0.12, 0, 0, 0.0515, 0.0515], [0.165, 0, 0, 0.0525, 0.0525], [0.175, 0, 0, 0.048, 0.048], [0.30, 0, 0, 0.017, 0.017], [0.305, 0, 0, 0.012, 0.012, 0, '#77705a'], [0.34, 0, 0, 0.009, 0.009, 0, '#77705a']] });
  } else {
    const west = kind === 'm416', L = RIFLES[kind].magLength, bend = west ? 0.03 : 0.062, hw = west ? 0.029 : 0.027;
    const rings = [];
    for (let i = 0; i <= 4; i++) { const t = i / 4; rings.push([0.02 - t * L, bend * t * t, 0, hw * 1.15, 0.0125 * 1.2]); }
    m.loft({ rings, n: 8, sq: 4, flat: true, bone: b, color: west ? TAN : '#2b2320', rough: 0.6 });
    m.box(bend, 0.018 - L, 0, hw + 0.003, 0.005, 0.0135, { bone: b, color: BLACK, rough: 0.6 });
  }
}

// Sabit kırmızı noktanın silaha özgü rayı.
export function buildRail(m, kind, bone) {
  const metal = { bone, color: BLACK, rough: .55, bevel: 0 };
  if (kind === 'm416') {
    m.box(.672,.044,0,.018,.004,.008,metal);
    m.box(.295,.044,0,.018,.004,.009,metal);
    return;
  }
  const mounts = {
    aug: [.29,.50,.038,.014], sniper: [.29,.53,.018,.016],
    mg: [.34,.505,.055,.011], shotgun: [.30,.42,.027,.011],
    launcher: [.22,.36,.022,.024],
  };
  if (mounts[kind]) m.prism(rail(...mounts[kind]), 0, .0105, metal);
}

/** Kırmızı noktanın pencere biçimi: üst köşeler yuvarlak, alt köşeler pahlı. grow: çerçevenin dışa payı. */
export const REDDOT = { x: 0.030, y: 0.041, w: 0.024, h: 0.0185 }; // camın yeri ve yarı ölçüleri
export function reddotWindow(grow = 0, Path = THREE.Shape) {
  const w = REDDOT.w + grow, h = REDDOT.h + grow, s = new Path();
  s.moveTo(-0.68 * w, -h); s.lineTo(0.68 * w, -h);
  s.quadraticCurveTo(0.95 * w, -0.78 * h, w, -0.35 * h); s.lineTo(w, 0.45 * h);
  s.quadraticCurveTo(0.98 * w, h, 0.72 * w, h); s.lineTo(-0.72 * w, h);
  s.quadraticCurveTo(-0.98 * w, h, -w, 0.45 * h); s.lineTo(-w, -0.35 * h);
  s.quadraticCurveTo(-0.95 * w, -0.78 * h, -0.68 * w, -h);
  return s;
}

/** Takılan nişangâh; orijin rayın üstü. Camda rough > 1: kaplamanın hafif kendi parıltısı. glazed false: cam konmaz (gözden bakışta ayrı çizilir). */
export function buildOptic(m, bone, glazed = true) {
  const B = { bone, color: '#1c1e1f', rough: 0.5 }, D = { bone, color: '#2b2e2c', rough: 0.6 };
  const glass = (color, glow = 0.3) => ({ bone, color, rough: 1 + glow });
  // Açık refleks: önde çerçeveli cam, ortada parlaklık düğmesi, arkada ışık yuvası
  const INK = { bone, color: '#c9c6b8', rough: 0.8, bevel: 0 }, HEX = { bone, color: '#08090a', rough: 0.9 };
  const across = (geo, x) => geo.rotateY(Math.PI / 2).translate(x, REDDOT.y, 0); // kesiti namluya dik çevirir
  m.box(0, 0.00425, 0, 0.036, 0.00425, 0.016, B); m.box(0, 0.0095, 0, 0.034, 0.002, 0.013, HEX);
  for (const z of [-0.0135, 0.0135]) m.box(0, -0.003, z, 0.034, 0.004, 0.0025, B); // ray çenesi
  m.box(-0.001, 0.014, 0, 0.039, 0.0035, 0.0165, B); m.box(0.029, 0.018, 0, 0.009, 0.003, 0.0165, B);
  const frame = reddotWindow(0.003), low = m.detail < 1;
  frame.holes.push(reddotWindow(0, THREE.Path));
  m.add(across(new THREE.ExtrudeGeometry(frame, { depth: 0.016, curveSegments: low ? 2 : 6, bevelEnabled: !low, bevelThickness: 0.0008, bevelSize: 0.0008, bevelOffset: -0.0008, bevelSegments: 1 }), 0.021), B);
  if (glazed) m.add(across(new THREE.ExtrudeGeometry(reddotWindow(), { depth: 0.001, curveSegments: low ? 2 : 6, bevelEnabled: false }), REDDOT.x), glass('#6e2a22'));
  // Tırtıllı düğme ve beyaz kademe çizgileri
  const kx = 0.003, kr = 0.0185;
  m.loft({ n: 20, flat: true, rings: [[0.0125, kx, 0, kr, kr], [0.0172, kx, 0, kr, kr], [0.0174, kx, 0, kr + 0.0006, kr + 0.0006], [0.0192, kx, 0, kr + 0.0006, kr + 0.0006], [0.0208, kx, 0, 0.0135, 0.0135]], ...D });
  for (const s of [-1, 1]) for (const d of [-0.007, 0, 0.007]) m.box(kx + d, 0.0149, s * Math.sqrt(kr * kr - d * d), 0.0004, 0.0013, 0.0004, INK);
  // Işık yuvası: arkaya alçalan pahlı kapak, öne inen yanaklar, boyuna tırtıllar
  m.loft({ axis: 'x', n: 8, sq: 3, flat: true, rings: [[-0.041, 0.0175, 0, 0.0065, 0.0155], [-0.035, 0.0175, 0, 0.0092, 0.0174], [-0.0165, 0.0175, 0, 0.0110, 0.0174]], ...D });
  for (const z of [-0.0146, 0.0146]) m.prism([[-0.018, 0.0175], [-0.004, 0.0175], [-0.0165, 0.0232], [-0.018, 0.0232]], z, 0.0018, D);
  for (let i = -2; i <= 2; i++) m.prism([[-0.035, 0.0255], [-0.0155, 0.0272], [-0.0155, 0.0288], [-0.034, 0.0271]], i * 0.0037, 0.0011, { ...B, bevel: 0 });
  m.box(-0.0162, 0.0222, 0, 0.0006, 0.0036, 0.0085, { ...HEX, bevel: 0 });
  m.loft({ n: 12, rings: [[0.0095, -0.040, 0, 0.0105, 0.0105], [0.0165, -0.040, 0, 0.0105, 0.0105]], flat: true, ...B }); // retikül seçici
  // Alyan başlı ayar ve bağlantı vidaları, sol yanda
  for (const [x, y, z, r] of [[-0.024, 0.0045, 0.016, 0.0038], [0.024, 0.0045, 0.016, 0.0038], [-0.024, 0.0140, 0.0165, 0.0032]]) {
    m.loft({ axis: 'z', n: 10, flat: true, rings: [[-z - 0.0022, x, y, r, r], [-z + 0.001, x, y, r, r]], ...D });
    m.loft({ axis: 'z', n: 6, flat: true, rings: [[-z - 0.0024, x, y, r * 0.55, r * 0.55], [-z - 0.001, x, y, r * 0.55, r * 0.55]], ...HEX });
  }
}

/** FPV dron: burnu +x, pervaneler +y'de, köşeden köşeye ~28 cm. `at` parçayı yerine koyan matris, `parts` çizilecekler. */
export const ROTORS = [[0.1, 0.1], [0.1, -0.1], [-0.1, 0.1], [-0.1, -0.1]], ROTOR_Y = 0.03;
export function buildDrone(m, bone, at = new THREE.Matrix4(), parts = ['body', 'blades', 'warhead']) {
  const turn = new THREE.Matrix4(), e = new THREE.Euler();
  const put = (g, color, rough, x, y, z, ry = 0, rz = 0) => m.add(g.applyMatrix4(turn.makeRotationFromEuler(e.set(0, ry, rz)).setPosition(x, y, z)).applyMatrix4(at), { bone, color, rough });
  const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), rod = (r, l, n = 8, r2 = r) => new THREE.CylinderGeometry(r2, r, l, n);
  if (parts.includes('body')) {
    put(box(0.17, 0.005, 0.045), '#17191a', 0.45, 0, 0, 0); put(box(0.135, 0.004, 0.036), '#17191a', 0.45, 0, 0.026, 0); // karbon plakalar
    put(box(0.07, 0.018, 0.03), '#2c332c', 0.6, 0.005, 0.013, 0);
    put(box(0.092, 0.032, 0.038), '#30343a', 0.7, -0.008, 0.045, 0); put(box(0.016, 0.036, 0.042), '#6a5a34', 0.9, -0.008, 0.045, 0); // pil ve bandı
    put(box(0.026, 0.028, 0.026), '#101112', 0.5, 0.08, 0.016, 0, 0, 0.35); put(rod(0.009, 0.012), '#1c2a33', 0.15, 0.095, 0.022, 0, 0, -1.22); // kamera
    put(rod(0.0025, 0.075, 5), '#101112', 0.6, -0.092, 0.05, 0, 0, 0.5); put(rod(0.008, 0.014, 7), '#3a3f3a', 0.6, -0.111, 0.085, 0, 0, 0.5); // anten
    for (const [x, z] of ROTORS) {
      put(box(0.125, 0.007, 0.017), '#17191a', 0.45, x * 0.58, 0.001, z * 0.58, -Math.atan2(z, x));
      put(rod(0.0135, 0.022), '#3b3e40', 0.35, x, 0.014, z);
    }
  }
  if (parts.includes('blades')) for (const [x, z] of ROTORS) put(box(0.13, 0.002, 0.012), '#3d4143', 0.5, x, ROTOR_Y, z, -Math.atan2(z, x)); // kollar boyunca toplu
  if (parts.includes('warhead')) { // altına bağlı başlık
    put(rod(0.023, 0.11, 10), '#34372a', 0.6, -0.012, -0.027, 0, 0, -Math.PI / 2);
    put(rod(0.023, 0.055, 10, 0.006), '#45442f', 0.6, 0.07, -0.027, 0, 0, -Math.PI / 2);
    for (const x of [-0.045, 0.022]) put(box(0.007, 0.052, 0.05), '#111213', 0.8, x, -0.025, 0);
  }
}
