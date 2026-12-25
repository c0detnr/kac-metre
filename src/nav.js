// Yol bulma: kaba hücrelerde A*, hücrelerin içi 5x5 örnek. İnce örnekler dar kapının hücreyle hizasız durmasını çözer.
// Saf; `space` src/body.js'ten gelir. Yol çağrısı katılara bakmaz, yalnız hazır örnekleri okur.

const SUB = 5;
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1]; // karşı yön: (d + 4) % 8
const DIAG = Math.SQRT2 - 1;

export function createNav({ space, bounds, step = 1, radius = 0.35, groundY = () => 0, loaded }) {
  // Sonsuz arazide yalnız aranan yolun hücrelerini örnekle. Pencere kayınca diziler yeniden kullanılır.
  let { x0, x1, z0, z1 } = bounds;
  const gap = step / SUB;
  if (loaded) { x0 = z0 = -96; x1 = z1 = 96; }
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), cells = nx * nz;
  const fx = nx * SUB, fz = nz * SUB;
  const spot = new Uint8Array(fx * fz); // 0 dolu, 1 boş, 2 hücrenin durağı
  const anchor = new Int32Array(cells).fill(-1); // hücreyi temsil eden örnek
  const link = new Uint8Array(cells), bent = new Uint8Array(cells); // yön bitleri; bent: düz çizgiyle geçilmez
  const sampled = new Uint8Array(cells), linked = new Uint8Array(cells);
  const prev = new Int32Array(fx * fz), seen = new Int32Array(fx * fz), queue = new Int32Array(9 * SUB * SUB);
  const cost = new Float64Array(cells), came = new Int8Array(cells), state = new Int32Array(cells);
  const region = new Int32Array(cells), stack = new Int32Array(cells); // bağlantılı bölge: kapalı alan aramadan anlaşılır
  const cols = Int16Array.from(region, (_, c) => c % nx), rows = Int16Array.from(region, (_, c) => Math.floor(c / nx));
  const shift = DX.map((d, i) => d + DZ[i] * nx);
  const heap = new Int32Array(cells * 8), rank = new Float64Array(cells * 8);
  const solids = [], raw = [], tail = [];
  let flood = 0, search = 0, size = 0, stale = true;

  const xOf = (i) => x0 + ((i % fx) + 0.5) * gap, zOf = (i) => z0 + (Math.floor(i / fx) + 0.5) * gap;
  const cellOf = (i) => Math.floor(Math.floor(i / fx) / SUB) * nx + Math.floor((i % fx) / SUB);
  const free = (x, z) => (!loaded || loaded(x,z)) && space.open(x, z, radius, groundY(x, z));
  function ensure(cx,cz) {
    if (cx >= 0 && cx < nx && cz >= 0 && cz < nz && !sampled[cz*nx+cx]) sample(cx,cz);
  }
  function neighbors(cx,cz) {
    for (let j=cz-1; j<=cz+1; j++) for (let i=cx-1; i<=cx+1; i++) ensure(i,j);
  }
  function occupied(i) {
    if (loaded) { const c = cellOf(i); ensure(cols[c],rows[c]); }
    return !spot[i];
  }

  // İki örnek arası düz yürünür mü: çizginin iki yanındaki örnekler boş olmalı.
  function clear(a, b) {
    const ax = a % fx, az = Math.floor(a / fx), dx = (b % fx) - ax, dz = Math.floor(b / fx) - az;
    const wide = Math.abs(dx) >= Math.abs(dz), n = Math.max(Math.abs(dx), Math.abs(dz));
    const major = wide ? Math.sign(dx) : Math.sign(dz) * fx, minor = wide ? fx : 1;
    const slope = (wide ? dz : dx) / n;
    for (let k = 1; k < n; k++) {
      const m = slope * k, lo = Math.floor(m + 1e-6), i = a + major * k + lo * minor;
      if (occupied(i) || (m - lo > 1e-6 && occupied(i + minor))) return false;
    }
    return true;
  }

  // Hücre kutusu içinde ince yayılma. Hedef -1 ise ilk rastlanan durakta biter. prev zinciri başlangıca döner.
  function spread(from, to, cx0, cz0, cx1, cz1) {
    const ax = Math.max(0, cx0) * SUB, az = Math.max(0, cz0) * SUB;
    const bx = Math.min(nx, cx1 + 1) * SUB, bz = Math.min(nz, cz1 + 1) * SUB;
    let head = 0, end = 1;
    queue[0] = from; prev[from] = -1; seen[from] = ++flood;
    while (head < end) {
      const i = queue[head++], x = i % fx, z = Math.floor(i / fx);
      if (to < 0 ? spot[i] === 2 : i === to) return i;
      for (let pass = 0; pass < 2; pass++) for (let d = pass; d < 8; d += 2) {
        const u = x + DX[d], v = z + DZ[d], j = v * fx + u;
        if (u < ax || u >= bx || v < az || v >= bz || !spot[j] || seen[j] === flood) continue;
        seen[j] = flood; prev[j] = i; queue[end++] = j;
      }
    }
    return -1;
  }

  const between = (a, b, from, to) => { // iki komşu hücrenin ortak kutusunda
    const ax = a % nx, az = Math.floor(a / nx), bx = b % nx, bz = Math.floor(b / nx);
    return spread(from, to, Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
  };

  function sample(cx, cz) {
    sampled[cz*nx+cx] = 1;
    const x = x0 + (cx + 0.5) * step, z = z0 + (cz + 0.5) * step, half = step / 2 + radius;
    const empty = (!loaded || loaded(x,z)) && !space.near(x, z, half * Math.SQRT2, solids).length && x - half >= x0 && x + half <= x1 && z - half >= z0 && z + half <= z1;
    let best = -1, bestD = Infinity;
    for (let v = 0; v < SUB; v++) for (let u = 0; u < SUB; u++) {
      const i = (cz * SUB + v) * fx + cx * SUB + u, d = Math.hypot(u - (SUB - 1) / 2, v - (SUB - 1) / 2);
      spot[i] = empty || free(xOf(i), zOf(i)) ? 1 : 0;
      if (spot[i] && d < bestD) { bestD = d; best = i; }
    }
    anchor[cz * nx + cx] = best;
    if (best >= 0) spot[best] = 2;
  }

  function connect(cx, cz, d) {
    const u = cx + DX[d], v = cz + DZ[d];
    if (u < 0 || u >= nx || v < 0 || v >= nz) return;
    const a = cz * nx + cx, b = v * nx + u, back = (d + 4) % 8, p = anchor[a], q = anchor[b];
    const some = p >= 0 && q >= 0, straight = some && clear(p, q), curved = some && !straight && between(a, b, p, q) >= 0;
    const mark = (map, on) => {
      map[a] = on ? map[a] | (1 << d) : map[a] & ~(1 << d);
      map[b] = on ? map[b] | (1 << back) : map[b] & ~(1 << back);
    };
    mark(link, straight || curved); mark(bent, curved);
  }

  function rebuild(cx0, cz0, cx1, cz1) {
    for (let cz = Math.max(0, cz0); cz <= Math.min(nz - 1, cz1); cz++)
      for (let cx = Math.max(0, cx0); cx <= Math.min(nx - 1, cx1); cx++) sample(cx, cz);
    for (let cz = Math.max(0, cz0 - 1); cz <= Math.min(nz - 1, cz1 + 1); cz++)
      for (let cx = Math.max(0, cx0 - 1); cx <= Math.min(nx - 1, cx1 + 1); cx++)
        for (let d = 0; d < 4; d++) connect(cx, cz, d);
    stale = true;
  }

  function label() {
    stale = false;
    region.fill(0);
    for (let c = 0, id = 0; c < cells; c++) {
      if (region[c]) continue;
      let top = 1;
      stack[0] = c; region[c] = ++id;
      while (top) {
        const a = stack[--top], links = link[a];
        for (let d = 0; d < 8; d++) {
          const n = a + shift[d];
          if ((links >> d & 1) && !region[n]) { region[n] = id; stack[top++] = n; }
        }
      }
    }
  }

  // Katı önce space'ten çıkarılır ya da eklenir, sonra çevresi burada yenilenir.
  function refresh(x, z, r) {
    const e = r + radius, c = (v, o) => Math.floor((v - o) / step);
    if (loaded) {
      for (let j=Math.max(0,c(z-e,z0)-1); j<=Math.min(nz-1,c(z+e,z0)+1); j++) {
        for (let i=Math.max(0,c(x-e,x0)-1); i<=Math.min(nx-1,c(x+e,x0)+1); i++) {
          const k = j*nx+i;
          sampled[k] = linked[k] = 0;
        }
      }
      return;
    }
    rebuild(c(x - e, x0), c(z - e, z0), c(x + e, x0), c(z + e, z0));
  }

  function nearest(p) {
    const cx = Math.max(0, Math.min(fx - 1, Math.floor((p.x - x0) / gap))), cz = Math.max(0, Math.min(fz - 1, Math.floor((p.z - z0) / gap)));
    let best = -1, bestD = Infinity;
    // Halka kare olduğu için ilk bulunandan sonra √2 kat dışına kadar bakılır.
    for (let r = 0, last = Math.max(fx, fz); r <= last; r++) {
      for (let v = Math.max(0, cz - r); v <= Math.min(fz - 1, cz + r); v++) {
        const skip = Math.abs(v - cz) === r ? 1 : 2 * r;
        for (let u = cx - r; u <= cx + r; u += skip) {
          const i = v * fx + u;
          if (u < 0 || u >= fx || occupied(i)) continue;
          const d = Math.hypot(xOf(i) - p.x, zOf(i) - p.z);
          if (d < bestD) { bestD = d; best = i; last = Math.min(last, Math.ceil(r * Math.SQRT2) + 1); }
        }
      }
    }
    return best;
  }

  const door = (i) => { // örneğin bağlandığı hücre durağı
    const c = cellOf(i), cx = c % nx, cz = Math.floor(c / nx);
    if (loaded) neighbors(cx,cz);
    return spread(i, -1, cx - 1, cz - 1, cx + 1, cz + 1);
  };

  function put(c, f) {
    let i = size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (rank[p] <= f) break;
      heap[i] = heap[p]; rank[i] = rank[p]; i = p;
    }
    heap[i] = c; rank[i] = f;
  }

  function take() {
    const top = heap[0], c = heap[--size], f = rank[size];
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= size) break;
      if (k + 1 < size && rank[k + 1] < rank[k]) k++;
      if (rank[k] >= f) break;
      heap[i] = heap[k]; rank[i] = rank[k]; i = k;
    }
    heap[i] = c; rank[i] = f;
    return top;
  }

  // Hedeften başlangıca arar; came zinciri böylece yürüyüş sırasında okunur.
  function astar(goal, start) {
    const sx = cols[start], sz = rows[start], opened = search + 1, closed = search += 2;
    size = 0; cost[goal] = 0; state[goal] = opened; put(goal, 0);
    while (size) {
      const c = take();
      if (c === start) return true;
      if (state[c] === closed) continue;
      state[c] = closed;
      if (loaded && !linked[c]) {
        neighbors(cols[c],rows[c]);
        for (let d=0; d<8; d++) connect(cols[c],rows[c],d);
        linked[c] = 1;
      }
      const links = link[c], bends = bent[c];
      for (let d = 0; d < 8; d++) {
        if (!(links >> d & 1)) continue;
        const n = c + shift[d], s = state[n];
        if (s === closed) continue;
        const g = cost[c] + (d & 1 ? Math.SQRT2 : 1) + (bends >> d & 1 ? 0.5 : 0);
        if (s === opened && g >= cost[n]) continue;
        state[n] = opened; cost[n] = g; came[n] = (d + 4) % 8;
        const hx = Math.abs(cols[n] - sx), hz = Math.abs(rows[n] - sz);
        put(n, g + Math.max(hx, hz) + DIAG * Math.min(hx, hz));
      }
    }
  }

  // İlk nokta başlangıcın kendisidir. Dolu uçlar en yakın boş yere oturur.
  function path(from, to, out = []) {
    if (loaded) {
      if (!loaded(from.x,from.z) || !loaded(to.x,to.z)) return null;
      if ([from,to].some(p => p.x<x0+24 || p.z<z0+24 || p.x>x1-24 || p.z>z1-24)) {
        x0 = Math.round((from.x+to.x)/64)*32-96; z0 = Math.round((from.z+to.z)/64)*32-96;
        x1 = x0+192; z1 = z0+192;
        sampled.fill(0); linked.fill(0); link.fill(0); bent.fill(0);
      }
      if ([from,to].some(p => p.x<x0 || p.z<z0 || p.x>=x1 || p.z>=z1)) return null;
    }
    const a = nearest(from), b = nearest(to);
    if (a < 0 || b < 0) return null;
    raw.length = tail.length = 0;
    if (a === b || clear(a, b)) raw.push(a, b);
    else {
      const last = door(b);
      for (let i = last; i >= 0; i = prev[i]) tail.push(i);
      const first = door(a);
      if (first < 0 || last < 0) return null;
      for (let i = first; i >= 0; i = prev[i]) raw.push(i);
      raw.reverse();
      const goal = cellOf(last);
      let c = cellOf(first);
      if (!loaded && stale) label();
      if (region[goal] !== region[c] || !astar(goal, c)) return null;
      while (c !== goal) {
        const d = came[c], n = c + shift[d];
        if (bent[c] >> d & 1) {
          between(c, n, anchor[n], anchor[c]);
          for (let i = prev[anchor[c]]; i >= 0; i = prev[i]) raw.push(i);
        } else raw.push(anchor[n]);
        c = n;
      }
      for (let i = 1; i < tail.length; i++) raw.push(tail[i]);
    }
    let n = 0;
    const emit = (x, z) => { const p = out[n] || (out[n] = { x: 0, z: 0 }); p.x = x; p.z = z; n++; };
    const end = (i, p) => { // boş uçta örneğin değil, istenen yerin kendisi
      const x = xOf(i), z = zOf(i), exact = Math.hypot(x - p.x, z - p.z) < 2 * gap && free(p.x, p.z);
      emit(exact ? p.x : x, exact ? p.z : z);
    };
    end(a, from);
    for (let i = 0, top = raw.length - 1; i < top;) {
      let j = i + 1, k = 2;
      while (i + k <= top && clear(raw[i], raw[i + k])) { j = i + k; k *= 2; }
      for (let hi = Math.min(i + k, top); j < hi;) {
        const mid = (j + hi + 1) >> 1;
        if (clear(raw[i], raw[mid])) j = mid; else hi = mid - 1;
      }
      if (j < top) emit(xOf(raw[j]), zOf(raw[j]));
      i = j;
    }
    end(b, to);
    out.length = n;
    return out;
  }

  if (!loaded) rebuild(0, 0, nx - 1, nz - 1);
  return { free, path, refresh };
}
