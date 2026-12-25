// Eriyen siperin hücre mantığı. THREE'siz ve saf; çizimi covers.js yapar.
// Siper kendi x-y düzleminde duran, z'de üç katmanlı levhadır (`rot` ile düşey eksende döner); mermi 3B gelir ve bir satırı boydan boya
// yok edebilir. Üstün hemen çökmemesini taşıyıcı sağlar (dikme, demir): `bridge` hücrelik düşey boşluğa kadar taşır.

export const CELL = 0.12;
export const COARSE_CELL = 0.24; // uzak düşman siperi, tek katman
export const LAYERS = 3;

// Denge. 1.8 x 1.2 m siper, yüzeye rastgele dağılan radius 0.1 / power 1 mermiyle %40 bütünlüğe iniş:
// tahta ~25, torba ~55, beton ~90 isabet. Vurulan hücre tek mermide delinir (force >= 1.3); dayanımı komşulara yayılma belirler.
export const MATERIALS = {
  // force: power 1'in tam isabette götürdüğü can (hücre canı 0.7-1.3) · spreadX/Y: mermi yarıçapına eklenen pay
  // bleed: komşu hücreye geçen hasar payı (güçle artar, patlamada fark kalmaz)
  // bridge: taşınabilen düşey boşluk · slump: true ise desteksiz hücre silinmez, aşağı çöker · layer: z katman kalınlığı (m)
  wood: { force: 1.35, bleed: 1, spreadX: 0.08, spreadY: -0.02, bridge: 2, slump: false, layer: 0.06 },
  sandbag: { force: 1.3, bleed: 0.4, spreadX: 0, spreadY: 0, bridge: 0, slump: true, layer: 0.1 },
  concrete: { force: 1.3, bleed: 0.12, spreadX: 0, spreadY: 0, bridge: 3, slump: false, layer: 0.08 },
  log: { force: 1.3, bleed: 0.6, spreadX: 0.03, spreadY: -0.03, bridge: 2, slump: false, layer: 0.08 },
  metal: { force: 1.3, bleed: 0.25, spreadX: 0, spreadY: 0, bridge: 3, slump: false, layer: 0.012 },
};
// Ağaç gövdesi: aynı yükseklikte ~12 isabette kırılır.
export const TRUNK = { force: 0.09, spread: 0.12, breakAt: 0.3, segment: 0.12 };
// Boşluğa komşu hücre bu kadar daha kolay kopar (kenardan ufalanma).
const EDGE_WEAKNESS = 0.25;

export class CoverGrid {
  constructor({ x, y, z = 0, w, h, material, coarse = false, rot = 0, random = Math.random }) {
    this.def = MATERIALS[material];
    if (!this.def) throw new Error(`Bilinmeyen siper malzemesi: ${material}`);
    const cell = coarse ? COARSE_CELL : CELL;
    this.nx = Math.max(1, Math.round(w / cell));
    this.ny = Math.max(1, Math.round(h / cell));
    this.nz = coarse ? 1 : LAYERS;
    this.depth = this.def.layer * LAYERS;
    this.cd = this.depth / this.nz;
    this.x = x;
    this.z = z;
    this.cos = Math.cos(rot);
    this.sin = Math.sin(rot);
    this.reach2 = (w * w + this.depth ** 2) / 4 + 1e-3; // plandaki çevrel dairenin karesi, yuvarlama payıyla
    this.force = this.def.force * (coarse ? 0.4 : 1); // hücre 4 kat büyük: siper aynı sürede erisin
    this.cw = w / this.nx;
    this.ch = h / this.ny;
    this.x0 = x - w / 2;
    this.y0 = y;
    this.w = w;
    this.h = h;
    this.total = this.nx * this.ny * this.nz;
    this.count = this.total;
    this.hp = new Float32Array(this.total);
    this.hp0 = new Float32Array(this.total);
    this.src = new Int32Array(this.total); // hücrenin ilk yeri; torba çökünce hücreyle taşınır
    this.cols = new Uint8Array(this.nx * this.ny); // x,y'de kaç z katmanı dolu
    for (let i = 0; i < this.total; i++) {
      this.hp[i] = this.hp0[i] = 0.7 + random() * 0.6;
      this.src[i] = i;
    }
    this.cols.fill(this.nz);
    this.seen = new Uint8Array(this.total);
    this.stack = new Int32Array(this.total);
    this.removed = []; // son damage() çağrısında kopan hücreler
    this.fallen = []; // son damage() çağrısında desteksiz kalıp düşenler
  }

  index(ix, iy, iz) { return (iz * this.ny + iy) * this.nx + ix; }
  solid(ix, iy, iz) {
    return ix >= 0 && iy >= 0 && iz >= 0 && ix < this.nx && iy < this.ny && iz < this.nz && this.hp[this.index(ix, iy, iz)] > 0;
  }
  integrity() { return this.count / this.total; }

  /** İlk dolu hücreye giriş oranı (0..1), yoksa -1. from/to: {x, y, z}. Eğik ışın katman katman izlenir. */
  raycast(from, to) {
    const ox = from.x - this.x, oz = from.z - this.z, dx = to.x - from.x, dz = to.z - from.z, { cos, sin } = this;
    const miss = ox * dz - oz * dx;
    if (miss * miss > this.reach2 * (dx * dx + dz * dz)) return -1; // planda siperin yakınından bile geçmiyor
    // Siperin yereline, oradan hücre birimine geç: ızgara [0,nx) x [0,ny) x [0,nz)
    P[0] = (ox * cos - oz * sin + this.w / 2) / this.cw; D[0] = (dx * cos - dz * sin) / this.cw; N[0] = this.nx;
    P[1] = (from.y - this.y0) / this.ch; D[1] = (to.y - from.y) / this.ch; N[1] = this.ny;
    P[2] = (ox * sin + oz * cos + this.depth / 2) / this.cd; D[2] = (dx * sin + dz * cos) / this.cd; N[2] = this.nz;
    let t0 = 0, t1 = 1, axis = -1;
    for (let k = 0; k < 3; k++) {
      if (D[k] === 0) { if (P[k] < 0 || P[k] >= N[k]) return -1; continue; }
      const a = (D[k] > 0 ? -P[k] : N[k] - P[k]) / D[k], b = (D[k] > 0 ? N[k] - P[k] : -P[k]) / D[k];
      if (a > t0) { t0 = a; axis = k; }
      if (b < t1) t1 = b;
    }
    if (t0 > t1 || (t0 === t1 && axis >= 0)) return -1;
    for (let k = 0; k < 3; k++) {
      const p = P[k] + D[k] * t0;
      // Giriş ekseni yuvarlamadan etkilenmesin; tam çizgi üstünde eksi yönde giden ışın alttaki hücrededir.
      const i = k === axis ? (D[k] > 0 ? 0 : N[k] - 1) : D[k] < 0 ? Math.ceil(p) - 1 : Math.floor(p);
      I[k] = Math.min(N[k] - 1, Math.max(0, i));
    }
    for (let t = t0; ;) {
      if (this.hp[this.index(I[0], I[1], I[2])] > 0) return t;
      let next = Infinity, step = 0;
      for (let k = 0; k < 3; k++) {
        if (D[k] === 0) continue;
        const u = (I[k] + (D[k] > 0 ? 1 : 0) - P[k]) / D[k];
        if (u < next) { next = u; step = k; }
      }
      if (next > 1) return -1;
      t = next;
      I[step] += Math.sign(D[step]);
      if (I[step] < 0 || I[step] >= N[step]) return -1;
    }
  }

  /** x: levha boyunca, merkezi siperin x'i (dönük siperde dünya x'i değildir). Hasar verir; `removed` ve `fallen` listelerini doldurur, değişen hücre olduysa true döner. */
  damage(x, y, radius, power) {
    const { def, nx, ny, nz } = this;
    this.removed.length = this.fallen.length = 0;
    const rx = radius + def.spreadX, ry = radius + def.spreadY;
    const px = x - this.x0, py = y - this.y0;
    const ix0 = Math.max(0, Math.floor((px - rx) / this.cw)), ix1 = Math.min(nx - 1, Math.floor((px + rx) / this.cw));
    const iy0 = Math.max(0, Math.floor((py - ry) / this.ch)), iy1 = Math.min(ny - 1, Math.floor((py + ry) / this.ch));
    let touched = false;
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      if (!this.cols[iy * nx + ix]) continue;
      // Hücre kutusuna en yakın uzaklık: isabet alan hücre her zaman tam hasar alır (pay: yan yüze isabette yuvarlama).
      const ex = Math.max(ix * this.cw - px, 0, px - (ix + 1) * this.cw) / rx;
      const ey = Math.max(iy * this.ch - py, 0, py - (iy + 1) * this.ch) / ry;
      const fall = 1 - ex * ex - ey * ey;
      if (fall <= 0) continue;
      const open = ix === 0 || ix === nx - 1 || iy === ny - 1
        || !this.cols[iy * nx + ix - 1] || !this.cols[iy * nx + ix + 1] || !this.cols[(iy + 1) * nx + ix];
      const amount = power * this.force * fall * (open ? 1 + EDGE_WEAKNESS : 1) * (ex + ey > 1e-6 ? Math.min(1, def.bleed * Math.max(1, power)) : 1);
      for (let iz = 0; iz < nz; iz++) {
        const i = this.index(ix, iy, iz);
        if (this.hp[i] <= 0) continue;
        touched = true;
        this.hp[i] -= amount;
        if (this.hp[i] <= 0) { this.#remove(i); this.removed.push(i); }
      }
    }
    if (this.removed.length && !def.slump) this.#dropUnsupported();
    return touched;
  }

  #remove(i) {
    this.hp[i] = 0;
    this.cols[i % (this.nx * this.ny)]--;
    this.count--;
  }

  // Zeminden taşarak yayıl; ulaşılamayan hücre desteksizdir.
  #dropUnsupported() {
    const { nx, ny, nz, seen, stack, hp } = this, layer = nx * ny;
    seen.fill(0);
    let n = 0;
    const visit = (i) => { if (hp[i] > 0 && !seen[i]) { seen[i] = 1; stack[n++] = i; } };
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++)
      for (let iy = 0; iy <= Math.min(this.def.bridge, ny - 1); iy++) visit(this.index(ix, iy, iz));
    while (n) {
      const i = stack[--n], ix = i % nx, iy = Math.floor(i / nx) % ny, iz = Math.floor(i / layer);
      if (ix > 0) visit(i - 1);
      if (ix < nx - 1) visit(i + 1);
      if (iz > 0) visit(i - layer);
      if (iz < nz - 1) visit(i + layer);
      if (iy > 0) visit(i - nx);
      for (let k = 1; k <= this.def.bridge + 1 && iy + k < ny; k++) visit(i + nx * k);
    }
    for (let i = 0; i < this.total; i++) if (hp[i] > 0 && !seen[i]) { this.#remove(i); this.fallen.push(i); }
  }

  /** Torba çökmesi: altı boş hücreleri bir satır indirir. onMove(yeniIndex), inen hücre sayısını döndürür. */
  slump(onMove) {
    if (!this.def.slump || this.count === this.total) return 0;
    const { nx, ny, nz, hp } = this;
    let moved = 0;
    for (let iz = 0; iz < nz; iz++) for (let iy = 1; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const i = this.index(ix, iy, iz), j = i - nx;
      if (hp[i] <= 0 || hp[j] > 0) continue;
      // Tek hücrelik boşluk kemer yapar, çökmez.
      if (this.solid(ix - 1, iy, iz) && this.solid(ix + 1, iy, iz) && this.solid(ix - 1, iy - 1, iz) && this.solid(ix + 1, iy - 1, iz)) continue;
      hp[j] = hp[i]; this.hp0[j] = this.hp0[i];
      hp[i] = 0;
      const s = this.src[j]; this.src[j] = this.src[i]; this.src[i] = s;
      this.cols[iy * nx + ix]--; this.cols[(iy - 1) * nx + ix]++;
      moved++;
      onMove?.(j);
    }
    return moved;
  }
}

/** Ayakta ağaç gövdesi. Kalınlık yükseklik dilimi başına tutulur; en zayıf dilim kırılınca üstü devrilir. */
export class TrunkGrid {
  constructor({ x, y, z = 0, w, h }) {
    Object.assign(this, { x, y, z, w, h, r: w / 2 });
    this.n = Math.max(4, Math.round(h / TRUNK.segment));
    this.hp = new Float32Array(this.n).fill(1);
    this.standing = h; // kırılınca kütüğün boyu
    this.broken = -1; // kırılan dilim
  }

  /** Yükseklikteki (yerel) yarıçap: yukarı doğru doğal incelme x hasar. */
  radius(ly) {
    const f = Math.min(this.n - 1, Math.max(0, (ly / this.h) * this.n - 0.5)), i = Math.floor(f), j = Math.min(this.n - 1, i + 1);
    return this.r * (1 - 0.45 * (ly / this.h)) * (0.22 + 0.78 * (this.hp[i] + (this.hp[j] - this.hp[i]) * (f - i)));
  }

  integrity() {
    let low = Math.min(1, this.standing / 1.2);
    for (let i = 0; i < this.n && i * (this.h / this.n) < Math.min(1.2, this.standing); i++) low = Math.min(low, this.hp[i]);
    return low;
  }

  raycast(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, ox = from.x - this.x, oz = from.z - this.z;
    const a = dx * dx + dz * dz, b = ox * dx + oz * dz, c = ox * ox + oz * oz;
    if (a === 0) return -1; // tam dikey ışın gövdeyi yandan kesmez
    const near = -b / a, miss = c - (b * b) / a; // eksene en yakın an ve uzaklığın karesi
    if (miss > this.r * this.r) return -1;
    // Yarıçap yüksekliğe bağlı: giriş noktasını iki adımda yaklaştır.
    let t = near;
    for (let k = 0; k < 3; k++) {
      const ly = from.y + dy * t - this.y;
      if (ly < 0 || ly >= this.standing) return -1;
      const r = this.radius(ly);
      if (miss > r * r) return -1;
      t = near - Math.sqrt((r * r - miss) / a);
    }
    if (t < 0) return c < this.r * this.r && near > 0 ? 0 : -1;
    return t <= 1 ? t : -1;
  }

  /** Kırıldığı çağrıda `broken` dolar; dokunduysa true. */
  damage(x, y, radius, power) {
    const reach = radius + TRUNK.spread, ex = Math.max(0, Math.abs(x - this.x) - this.r) / reach, seg = this.h / this.n;
    let touched = false;
    for (let i = 0; i < this.n && i * seg < this.standing; i++) {
      const ey = Math.max(i * seg - (y - this.y), 0, y - this.y - (i + 1) * seg) / reach, fall = 1 - ex * ex - ey * ey;
      if (fall <= 0) continue;
      touched = true;
      this.hp[i] = Math.max(0, this.hp[i] - power * TRUNK.force * fall);
    }
    if (touched && this.broken < 0) {
      let low = 0;
      for (let i = 1; i < this.n; i++) if (this.hp[i] < this.hp[low]) low = i;
      if (this.hp[low] < TRUNK.breakAt) { this.broken = low; this.standing = (low + 0.5) * seg; }
    }
    return touched;
  }
}

const P = [0, 0, 0], D = [0, 0, 0], N = [0, 0, 0], I = [0, 0, 0];
