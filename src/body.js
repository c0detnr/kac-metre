// Serbest harekette gövde ile dünya: çarpışma, ışın ve siper bulma. Saf matematik, three.js yok.
// Katının yeri ya da ölçüsü değişirse remove + add gerekir: ızgara ve açı eklerken hesaplanır.

const CELL = 4; // m, hızlı sorgu ızgarası
const BODY = 1.7; // m, gövdenin çarpışan boyu
const RADIUS = 0.35; // m, siperdeki asker dairesi
const STAND = 0.45; // m, asker ile siper yüzü arası
const LOW = 0.75, TALL = 1.5, WIDE = 0.45, LIFT = 0.4; // m, siper sayılma ölçüleri
const EDGE = 0.35; // m, uç sayılan pay
const LEAD = 0.6; // m, siper yeri bakılan yöne bu kadar kayar
const SKIN = 0.015; // m, yüzün hemen içi: ince sac levha da yakalansın
const EPS = 1e-4;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createSpace({ solids = [], bounds }) {
  const { x0, x1, z0, z1 } = bounds, sparse = !Number.isFinite(x0);
  const ox = sparse ? 0 : x0, oz = sparse ? 0 : z0;
  const cols = Math.max(1, Math.ceil((x1 - x0) / CELL)), rows = Math.max(1, Math.ceil((z1 - z0) / CELL));
  const cells = sparse ? new Map() : Array.from({ length: cols * rows }, () => []);
  const records = new Map();
  const found = []; // gather() sonucu
  const candidates = [], probe = { x: 0, z: 0 };
  // Dönen nesne sonraki raycast çağrısında yeniden doldurulur.
  const hit = { solid: null, t: 0, nx: 0, ny: 0, nz: 0 };
  let count = 0, stamp = 0, outX = 0, outZ = 0;

  // Sınır dışındaki katı kenar hücresine yazılır, dışarıdaki sorgu da oraya bakar.
  const col = (x) => sparse ? Math.floor(x / CELL) : clamp(Math.floor((x - x0) / CELL), 0, cols - 1);
  const row = (z) => sparse ? Math.floor(z / CELL) : clamp(Math.floor((z - z0) / CELL), 0, rows - 1);
  const empty = [];
  const lookup = (i,j) => sparse ? cells.get(i + ',' + j) ?? empty : cells[j * cols + i];

  function eachCell(r, fn) {
    const { s, cos, sin } = r;
    const ex = Math.abs(cos) * s.hw + Math.abs(sin) * s.hd, ez = Math.abs(sin) * s.hw + Math.abs(cos) * s.hd;
    for (let j = row(s.z - ez); j <= row(s.z + ez); j++)
      for (let i = col(s.x - ex); i <= col(s.x + ex); i++) {
        if (!sparse) { fn(cells[j * cols + i]); continue; }
        const id = i + ',' + j, bucket = cells.get(id) ?? [];
        fn(bucket);
        if (bucket.length) cells.set(id,bucket); else cells.delete(id);
      }
  }

  function add(s) {
    if (records.has(s)) return;
    const r = { s, cos: Math.cos(s.rot || 0), sin: Math.sin(s.rot || 0), stamp: 0 };
    records.set(s, r);
    eachCell(r, (cell) => cell.push(r));
  }

  function remove(s) {
    const r = records.get(s);
    if (!r) return;
    eachCell(r, (cell) => cell.splice(cell.indexOf(r), 1));
    records.delete(s);
  }

  function gather(x, z, r) {
    count = 0; stamp++;
    const i1 = col(x + r), j1 = row(z + r);
    for (let j = row(z - r); j <= j1; j++) for (let i = col(x - r); i <= i1; i++) {
      const cell = lookup(i,j);
      for (let k = 0; k < cell.length; k++) {
        const rec = cell[k];
        if (rec.stamp !== stamp) { rec.stamp = stamp; found[count++] = rec; }
      }
    }
  }

  function near(x, z, r, out) {
    out.length = 0;
    gather(x, z, r);
    for (let k = 0; k < count; k++) {
      const { s, cos, sin } = found[k], dx = x - s.x, dz = z - s.z;
      const ox = Math.max(0, Math.abs(dx * cos - dz * sin) - s.hw), oz = Math.max(0, Math.abs(dx * sin + dz * cos) - s.hd);
      if (ox * ox + oz * oz <= r * r) out.push(s);
    }
    return out;
  }

  // En derin girişimin boyu; çıkış yönü outX, outZ.
  function deepest(x, z, radius, y) {
    let depth = 0;
    gather(x, z, radius);
    for (let k = 0; k < count; k++) {
      const { s, cos, sin } = found[k];
      if (s.y1 <= y || s.y0 >= y + BODY) continue;
      const dx = x - s.x, dz = z - s.z, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
      let ox = lx - clamp(lx, -s.hw, s.hw), oz = lz - clamp(lz, -s.hd, s.hd), d = 0;
      if (ox || oz) {
        const len = Math.hypot(ox, oz);
        d = radius - len; ox /= len; oz /= len;
      } else { // merkez katının içinde: en yakın yüzden çıkar
        const px = s.hw - Math.abs(lx), pz = s.hd - Math.abs(lz);
        d = radius + Math.min(px, pz);
        if (px < pz) ox = lx < 0 ? -1 : 1; else oz = lz < 0 ? -1 : 1;
      }
      if (d > depth) { depth = d; outX = ox * cos + oz * sin; outZ = oz * cos - ox * sin; }
    }
    return depth;
  }

  const inside = (x, z, radius) => x >= x0 + radius - EPS && x <= x1 - radius + EPS && z >= z0 + radius - EPS && z <= z1 - radius + EPS;
  const open = (x, z, radius, y) => inside(x, z, radius) && deepest(x, z, radius, y) < EPS;

  // Sığdıysa true. Dar açılı köşede itmeler birbirini bozar; kalanı move geri alır.
  function push(pos, radius, y) {
    for (let i = 0; i < 8; i++) {
      pos.x = clamp(pos.x, x0 + radius, x1 - radius);
      pos.z = clamp(pos.z, z0 + radius, z1 - radius);
      const depth = deepest(pos.x, pos.z, radius, y);
      if (depth < EPS) return true;
      pos.x += outX * depth; pos.z += outZ * depth;
    }
    pos.x = clamp(pos.x, x0 + radius, x1 - radius);
    pos.z = clamp(pos.z, z0 + radius, z1 - radius);
    return false;
  }

  function move(pos, dx, dz, radius, y) {
    // Yarım yarıçaplık adımda merkez, en ince duvarın bile karşı yüzüne yaklaşamaz.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius / 2)));
    let fits = push(pos, radius, y);
    for (let i = 0; i < steps; i++) {
      const x = pos.x, z = pos.z;
      pos.x += dx / steps; pos.z += dz / steps;
      const ok = push(pos, radius, y);
      // İstenen yöne ilerletmeyen sonuç iç köşede titremedir.
      if (fits && (!ok || (pos.x - x) * dx + (pos.z - z) * dz <= 0)) { pos.x = x; pos.z = z; break; }
      fits = ok;
    }
    return pos;
  }

  function hitBox(r, from, dx, dy, dz) {
    const { s, cos, sin } = r, ox = from.x - s.x, oz = from.z - s.z;
    let enter = -Infinity, exit = 1, axis = 0, sign = 0;
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? ox * cos - oz * sin : a === 1 ? from.y : ox * sin + oz * cos;
      const d = a === 0 ? dx * cos - dz * sin : a === 1 ? dy : dx * sin + dz * cos;
      const lo = a === 0 ? -s.hw : a === 1 ? s.y0 : -s.hd, hi = a === 0 ? s.hw : a === 1 ? s.y1 : s.hd;
      if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) return; continue; }
      const t0 = ((d > 0 ? lo : hi) - o) / d, t1 = ((d > 0 ? hi : lo) - o) / d;
      if (t0 > enter) { enter = t0; axis = a; sign = d > 0 ? -1 : 1; }
      if (t1 < exit) exit = t1;
    }
    if (enter > exit || exit < 0 || Math.max(0, enter) >= hit.t) return;
    hit.solid = s;
    hit.nx = hit.ny = hit.nz = 0;
    if (enter < 0) { // ışın katının içinde başlıyor
      const len = Math.hypot(dx, dy, dz) || 1;
      hit.t = 0; hit.nx = -dx / len; hit.ny = -dy / len; hit.nz = -dz / len;
      return;
    }
    hit.t = enter;
    if (axis === 0) { hit.nx = sign * cos; hit.nz = -sign * sin; }
    else if (axis === 1) hit.ny = sign;
    else { hit.nx = sign * sin; hit.nz = sign * cos; }
  }

  function raycast(from, to, { covers = false } = {}) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    let i = Math.floor((from.x - ox) / CELL), j = Math.floor((from.z - oz) / CELL);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const di = dx ? CELL / Math.abs(dx) : Infinity, dj = dz ? CELL / Math.abs(dz) : Infinity;
    let ti = dx ? (ox + (i + (dx > 0)) * CELL - from.x) / dx : Infinity;
    let tj = dz ? (oz + (j + (dz > 0)) * CELL - from.z) / dz : Infinity;
    hit.solid = null; hit.t = Infinity; stamp++;
    for (;;) {
      const cell = sparse ? lookup(i,j) : cells[clamp(j, 0, rows - 1) * cols + clamp(i, 0, cols - 1)];
      for (let k = 0; k < cell.length; k++) {
        const r = cell[k];
        if (r.stamp === stamp) continue;
        r.stamp = stamp;
        // Su yalnız yürümeyi keser; kutusu görünen yüzeyden yüksektir, mermi havada durmasın.
        if (r.s.material !== 'water' && (covers || !r.s.cover)) hitBox(r, from, dx, dy, dz);
      }
      const t = Math.min(ti, tj);
      if (t > 1 || t >= hit.t) break;
      if (ti < tj) { i += si; ti += di; } else { j += sj; tj += dj; }
    }
    return hit.solid ? hit : null;
  }

  const shields = (s, y) => s.material !== 'water' && s.y1 - y >= LOW && s.y0 - y <= LIFT;

  // Yüzün `along` noktasının hemen arkasındaki katı. Bölünmüş duvarın parçaları böylece tek yüz olur.
  function behind(tut, along) {
    const shift = along - tut.along, depth = STAND + SKIN;
    const x = tut.x + tut.tx * shift - tut.nx * depth, z = tut.z + tut.tz * shift - tut.nz * depth;
    let best = null;
    gather(x, z, 0);
    for (let k = 0; k < count; k++) {
      const { s, cos, sin } = found[k], dx = x - s.x, dz = z - s.z;
      if (s.thin || !shields(s, tut.y) || (best && best.y1 >= s.y1)) continue;
      if (Math.abs(dx * cos - dz * sin) <= s.hw + EPS && Math.abs(dx * sin + dz * cos) <= s.hd + EPS) best = s;
    }
    return best;
  }

  const roomAt = (tut, along) => open(tut.x + tut.tx * (along - tut.along), tut.z + tut.tz * (along - tut.along), RADIUS, tut.y);
  const holds = (tut, along) =>
    (tut.solid.thin ? along >= tut.min && along <= tut.max : behind(tut, along)) && roomAt(tut, along);

  function limit(tut, dir) {
    let along = tut.along;
    while (holds(tut, along + dir * 0.1)) along += dir * 0.1;
    for (let step = 0.05; step > 0.001; step /= 2) if (holds(tut, along + dir * step)) along += dir * step;
    return along;
  }

  // İç köşede de kayma biter ama dışarı çıkılacak yer yoktur: orası uç sayılmaz.
  function settle(tut) {
    const right = tut.max - tut.along, left = tut.along - tut.min;
    const r = right <= EDGE && roomAt(tut, tut.max + STAND), l = left <= EDGE && roomAt(tut, tut.min - STAND);
    tut.edge = r && (!l || right <= left) ? 1 : l ? -1 : 0;
    tut.tall = tut.solid.y1 - tut.y >= TALL;
    return tut;
  }

  function findCover(pos, yaw, reach = 3) {
    const { x: px, y, z: pz } = pos, lookX = Math.sin(yaw), lookZ = -Math.cos(yaw);
    let best = null, bestScore = Infinity;
    for (const s of near(px, pz, reach + STAND, candidates)) {
      if (!shields(s, y)) continue;
      const { cos, sin } = records.get(s), sx = px - s.x, sz = pz - s.z, far = Math.hypot(sx, sz);
      for (let face = 0; face < (s.thin ? 1 : 4); face++) {
        const sign = face < 2 ? 1 : -1;
        let nx = sign * sin, nz = sign * cos, depth = s.hd, half = s.hw;
        if (s.thin) {
          if (far < EPS) break;
          nx = sx / far; nz = sz / far;
          const a = Math.abs(nx * cos - nz * sin), b = Math.abs(nx * sin + nz * cos);
          depth = a * s.hw + b * s.hd; half = b * s.hw + a * s.hd;
        } else if (face % 2) { nx = sign * cos; nz = -sign * sin; depth = s.hw; half = s.hd; }
        if ((!s.thin && half * 2 < WIDE) || sx * nx + sz * nz <= depth) continue;
        const tx = nz, tz = -nx, here = sx * tx + sz * tz;
        // Önce bakılan yöne doğru, orası doluysa tam karşısı ve iki yanı.
        for (let k = 0; k < 4; k++) {
          const along = clamp(here + (k === 0 ? (lookX * tx + lookZ * tz) * LEAD : k === 1 ? 0 : k === 2 ? LEAD : -LEAD), -half, half);
          const fx = s.x + nx * depth + tx * along, fz = s.z + nz * depth + tz * along;
          const facing = ((fx - px) * lookX + (fz - pz) * lookZ) / (Math.hypot(fx - px, fz - pz) || 1);
          const x = fx + nx * STAND, z = fz + nz * STAND, dist = Math.hypot(x - px, z - pz);
          const score = dist + 3 * (1 - facing) + 0.5 * (1 + nx * lookX + nz * lookZ);
          if (facing < 0.2 || dist > reach || score >= bestScore || !open(x, z, RADIUS, y)) continue;
          probe.x = px; probe.z = pz;
          move(probe, x - px, z - pz, RADIUS, y);
          if (Math.hypot(probe.x - x, probe.z - z) > 0.05) continue;
          bestScore = score;
          best = { solid: s, x, y, z, nx, nz, tx, tz, along, min: -half, max: half, tall: false, edge: 0 };
          break;
        }
      }
    }
    if (!best) return null;
    const min = limit(best, -1), max = limit(best, 1);
    best.min = min; best.max = max;
    return settle(best);
  }

  function slide(tut, metres) {
    const along = clamp(tut.along + metres, tut.min, tut.max), solid = tut.solid.thin ? tut.solid : behind(tut, along);
    if (solid) {
      tut.x += tut.tx * (along - tut.along); tut.z += tut.tz * (along - tut.along);
      tut.along = along; tut.solid = solid;
    } else if (metres > 0) tut.max = tut.along; // komşu parça bu arada yıkılmış
    else if (metres < 0) tut.min = tut.along;
    return settle(tut);
  }

  solids.forEach(add);
  return { add, remove, near, open, push, move, raycast, findCover, slide };
}
