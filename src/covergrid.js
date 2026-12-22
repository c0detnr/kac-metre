// Eriyen siperin hücre mantığı. THREE'siz ve saf; çizimi covers.js yapar.
// Yatay mermi bir satırı tamamen oyduğunda üst kısım zeminden kopar. Üstün hemen
// çökmemesini taşıyıcı sağlar (tahtada dikme, betonda demir): `bridge` hücrelik düşey boşluğa kadar taşır.

export const CELL = 0.12;
export const LAYERS = 3;

// Denge. 1.2 x 1.1 m siper, radius 0.1 / power 1 mermi: tahta ~12, torba ~30, beton ~60 isabet.
export const MATERIALS = {
  // force: power 1'in tam isabette götürdüğü can (hücre canı ~1) · spreadX/Y: mermi yarıçapına eklenen dağılma
  // bridge: taşınabilen düşey boşluk · slump: true ise desteksiz hücre silinmez, aşağı çöker
  wood: { force: 1.25, spreadX: 0.2, spreadY: 0.05, bridge: 2, slump: false },
  sandbag: { force: 0.67, spreadX: 0.06, spreadY: 0.06, bridge: 0, slump: true },
  concrete: { force: 0.33, spreadX: 0.05, spreadY: 0.05, bridge: 3, slump: false },
};
// Boşluğa komşu hücre bu kadar daha kolay kopar (kenardan ufalanma).
const EDGE_WEAKNESS = 0.25;

export class CoverGrid {
  constructor({ x, y, w, h, material, random = Math.random }) {
    this.def = MATERIALS[material];
    if (!this.def) throw new Error(`Bilinmeyen siper malzemesi: ${material}`);
    this.nx = Math.max(1, Math.round(w / CELL));
    this.ny = Math.max(1, Math.round(h / CELL));
    this.nz = LAYERS;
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

  blocks(y) {
    const iy = Math.floor((y - this.y0) / this.ch);
    if (iy < 0 || iy >= this.ny) return false;
    for (let ix = 0; ix < this.nx; ix++) if (this.cols[iy * this.nx + ix]) return true;
    return false;
  }

  /** İlk dolu hücreye giriş oranı (0..1), yoksa -1. */
  raycast(ax, ay, bx, by) {
    // Hücre birimine geç: ızgara [0,nx) x [0,ny)
    const px = (ax - this.x0) / this.cw, py = (ay - this.y0) / this.ch;
    const dx = (bx - ax) / this.cw, dy = (by - ay) / this.ch;
    let t0 = 0, t1 = 1, axis = -1;
    if (dx === 0) { if (px < 0 || px >= this.nx) return -1; } else {
      const a = (dx > 0 ? -px : this.nx - px) / dx, b = (dx > 0 ? this.nx - px : -px) / dx;
      if (a > t0) { t0 = a; axis = 0; }
      if (b < t1) t1 = b;
    }
    if (dy === 0) { if (py < 0 || py >= this.ny) return -1; } else {
      const a = (dy > 0 ? -py : this.ny - py) / dy, b = (dy > 0 ? this.ny - py : -py) / dy;
      if (a > t0) { t0 = a; axis = 1; }
      if (b < t1) t1 = b;
    }
    if (t0 >= t1 && !(dx === 0 && dy === 0)) return -1;

    // Tam çizgi üstünde: eksi yönde giden ışın alttaki/soldaki hücrededir. Giriş ekseni yuvarlamadan etkilenmesin.
    let ix = axis === 0 ? (dx > 0 ? 0 : this.nx - 1) : cellAt(px + dx * t0, dx, this.nx);
    let iy = axis === 1 ? (dy > 0 ? 0 : this.ny - 1) : cellAt(py + dy * t0, dy, this.ny);
    const sx = Math.sign(dx), sy = Math.sign(dy);
    let t = t0;
    while (ix >= 0 && iy >= 0 && ix < this.nx && iy < this.ny) {
      if (this.cols[iy * this.nx + ix]) return t;
      const tx = sx ? (ix + (sx > 0 ? 1 : 0) - px) / dx : Infinity;
      const ty = sy ? (iy + (sy > 0 ? 1 : 0) - py) / dy : Infinity;
      t = Math.min(tx, ty);
      if (t > 1 || t === Infinity) return -1;
      if (tx <= ty) ix += sx; else iy += sy;
    }
    return -1;
  }

  /** Hasar verir; `removed` ve `fallen` listelerini doldurur, değişen hücre olduysa true döner. */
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
      // Hücre kutusuna en yakın uzaklık: isabet alan hücre her zaman tam hasar alır.
      const ex = Math.max(ix * this.cw - px, 0, px - (ix + 1) * this.cw) / rx;
      const ey = Math.max(iy * this.ch - py, 0, py - (iy + 1) * this.ch) / ry;
      const fall = 1 - ex * ex - ey * ey;
      if (fall <= 0) continue;
      const open = ix === 0 || ix === nx - 1 || iy === ny - 1
        || !this.cols[iy * nx + ix - 1] || !this.cols[iy * nx + ix + 1] || !this.cols[(iy + 1) * nx + ix];
      const amount = power * def.force * fall * (open ? 1 + EDGE_WEAKNESS : 1);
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

function cellAt(p, d, n) {
  const i = d < 0 ? Math.ceil(p) - 1 : Math.floor(p);
  return Math.min(n - 1, Math.max(0, i));
}
