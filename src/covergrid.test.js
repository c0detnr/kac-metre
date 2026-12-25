import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CoverGrid, TrunkGrid } from './covergrid.js';
import { createCovers } from './covers.js';

const W = 1.8, H = 1.2, Z = -0.9;
// Aynı sonucu veren küçük rastgele üreteç (mulberry32)
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const make = (material, seed = 1, o = {}) => new CoverGrid({ x: 5, y: 0.2, z: Z, w: W, h: H, material, random: rng(seed), ...o });
const v = (x, y, z) => ({ x, y, z });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const colX = (g, ix) => g.x0 + (ix + 0.5) * g.cw, rowY = (g, iy) => g.y0 + (iy + 0.5) * g.ch;
function clearCell(g, ix, iy, layers = [...Array(g.nz).keys()]) {
  for (const iz of layers) { const i = g.index(ix, iy, iz); if (g.hp[i] > 0) { g.hp[i] = 0; g.cols[iy * g.nx + ix]--; g.count--; } }
}

test('z yönündeki ışın iki yönden de levhanın yüzünde durur', () => {
  const g = make('wood'), y = 0.8;
  near(g.raycast(v(5, y, -20), v(5, y, 0)), (20 + Z - g.depth / 2) / 20);
  near(g.raycast(v(5, y, 0), v(5, y, -20)), (-Z - g.depth / 2) / 20);
  assert.equal(g.raycast(v(5, y, 0), v(5, y, -0.5)), -1, 'kısa ışın ulaşmaz');
  assert.equal(g.raycast(v(5, 0.2 + H + 0.01, 0), v(5, 0.2 + H + 0.01, -20)), -1, 'üstten geçer');
  assert.equal(g.raycast(v(5 + W / 2 + 0.01, y, 0), v(5 + W / 2 + 0.01, y, -20)), -1, 'yandan geçer');
  assert.equal(g.raycast(v(0, y, -3), v(10, y, -3)), -1, 'levhaya paralel, uzaktan geçer');
  assert.equal(g.raycast(v(0, y, Z), v(10, y, Z)) > 0, true, 'levha düzleminde yandan gelen durur');
  assert.equal(g.raycast(v(5, y, Z), v(5, y, 0)), 0, 'içeriden başlayan hemen durur');
});

test('hücre sınırına tam isabet eden ışın sızmaz', () => {
  const g = make('concrete', 1, { x: W / 2, y: 0, z: 0 });
  for (const dir of [1, -1]) for (let iy = 0; iy < g.ny; iy++) for (let ix = 0; ix < g.nx; ix++)
    assert.ok(g.raycast(v(ix * g.cw, iy * g.ch, dir), v(ix * g.cw, iy * g.ch, -dir)) >= 0, `köşe ${ix},${iy}`);
  assert.equal(g.raycast(v(0.5, g.h, 1), v(0.5, g.h, -1)), -1, 'üst kenar siperin dışıdır');
});

test('mermi ancak yolundaki tüm katmanlar boşsa delikten geçer', () => {
  const g = make('sandbag'), x = colX(g, 7), y = rowY(g, 5), a = v(x, y, 0), b = v(x, y, -20);
  clearCell(g, 7, 5, [0, 2]);
  assert.ok(g.raycast(a, b) > 0 && g.raycast(b, a) > 0, 'orta katman durdurur');
  near(g.raycast(a, b), (-Z - g.cd / 2) / 20);
  clearCell(g, 7, 5);
  assert.equal(g.raycast(a, b), -1);
  assert.equal(g.raycast(b, a), -1);
  assert.ok(g.raycast(v(colX(g, 8), y, 0), v(colX(g, 8), y, -20)) > 0, 'yanındaki hücre durur');
});

test('eğik ışın katmanlar arasında kayar: düz delikten geçmez, eğik tünelden geçer', () => {
  const g = make('sandbag'), y = rowY(g, 5);
  clearCell(g, 7, 5);
  const s = 0.9 * g.cw / g.cd; // katman başına bir hücreye yakın kayan eğim
  const a = v(colX(g, 7) + s, y, Z + 1), b = v(colX(g, 7) - s, y, Z - 1);
  assert.ok(g.raycast(a, b) > 0 && g.raycast(b, a) > 0);
  clearCell(g, 8, 5, [2]); clearCell(g, 6, 5, [0]);
  clearCell(g, 8, 5, [1]); clearCell(g, 6, 5, [1]);
  assert.equal(g.raycast(a, b), -1);
  assert.equal(g.raycast(b, a), -1);
});

test('her malzemede tek mermi okunur bir delik açar', () => {
  for (const m of ['wood', 'sandbag', 'concrete', 'log', 'metal']) for (let s = 1; s < 20; s++) {
    const g = make(m, s), a = v(5.03, 0.77, -20), b = v(5.03, 0.77, 0);
    assert.ok(g.raycast(a, b) > 0);
    g.damage(5.03, 0.77, 0.1, 1);
    assert.equal(g.raycast(a, b), -1, m);
    assert.ok(g.integrity() > 0.9, `${m} ${g.integrity()}`);
  }
});

test('hasar yereldir, sayaçlar tutar, patlama siperi yok eder', () => {
  const g = make('concrete');
  assert.equal(g.damage(20, 0.8, 0.1, 1), false, 'uzak isabet dokunmaz');
  for (let n = 0; n < 4; n++) g.damage(5, 0.8, 0.1, 1);
  assert.ok(g.solid(0, 4, 0));
  assert.equal(g.hp.filter((hp) => hp > 0).length, g.count);
  assert.equal(g.cols.reduce((a, b) => a + b), g.count);
  g.damage(5, 0.6, 2, 8);
  assert.ok(g.integrity() < 0.1);
});

test('taşıyıcının tutamadığı boşlukta üst kısım düşer', () => {
  const g = make('wood');
  for (const iy of [3, 4]) for (let ix = 0; ix < g.nx; ix++) clearCell(g, ix, iy);
  g.damage(5, rowY(g, 1), 0.01, 2);
  assert.equal(g.fallen.length, 0, 'iki satırlık boşluğu dikme taşır');
  for (let ix = 0; ix < g.nx; ix++) clearCell(g, ix, 5);
  g.damage(5.5, rowY(g, 0), 0.01, 2);
  assert.equal(g.fallen.length, g.nx * 4 * g.nz);
});

test('kum torbası silinmez, aşağı çöker', () => {
  const g = make('sandbag');
  for (let ix = 0; ix < g.nx; ix++) clearCell(g, ix, 4);
  const n = g.count;
  assert.ok(g.slump() > 0);
  assert.equal(g.count, n);
  assert.equal(g.raycast(v(5, rowY(g, 9), 0), v(5, rowY(g, 9), -5)), -1, 'boyu kısaldı');
  assert.equal(new Set(g.src).size, g.total, 'hücre kimlikleri benzersiz');
  assert.equal(g.slump(), 0);
});

test('ağaç gövdesi vurulan yükseklikte incelir, kırılır, kütüğü kalır', () => {
  const g = new TrunkGrid({ x: 2, y: 0, z: -10, w: 0.5, h: 6 });
  const a = v(2, 1.5, 0), b = v(2, 1.5, -40);
  near(g.raycast(a, b), (10 - g.radius(1.5)) / 40);
  near(g.raycast(b, a), (30 - g.radius(1.5)) / 40);
  assert.equal(g.raycast(v(2.4, 1.5, 0), v(2.4, 1.5, -40)), -1);
  assert.equal(g.raycast(v(2, 7, 0), v(2, 7, -40)), -1);
  const r0 = g.radius(1.5), high = g.radius(4);
  let hits = 0;
  while (g.broken < 0 && hits < 100) {
    g.damage(2, 1.5, 0.1, 1); hits++;
    if (hits === 5) { assert.ok(g.radius(1.5) < r0 * 0.8); assert.equal(g.radius(4), high); }
  }
  assert.ok(hits >= 6 && hits <= 14, `${hits} isabet`);
  assert.ok(Math.abs(g.standing - 1.5) < 0.2);
  assert.equal(g.raycast(v(2, 3, 0), v(2, 3, -40)), -1, 'üstü artık yok');
  assert.ok(g.raycast(v(2, 0.8, 0), v(2, 0.8, -40)) > 0, 'kütük durdurur');
});

function hitsToUseless(material, seed, coarse) {
  const r = rng(seed), g = make(material, seed, { coarse });
  let hits = 0;
  for (let n = 0; n < 5000 && g.integrity() > 0.4; n++) {
    const x = g.x0 + r() * W, y = 0.2 + r() * H;
    if (n % 3 === 0) g.slump();
    if (g.raycast(v(x + (r() - 0.5) * 4, y + (r() - 0.3), -30), v(x, y, Z)) < 0 && g.raycast(v(x, y, -3), v(x, y, 0)) < 0) continue;
    hits++;
    g.damage(x, y, 0.1, 1);
  }
  return hits;
}

test('denge: 1.8 x 1.2 m sipere dağılan mermiyle tahta ~25, torba ~55, beton ~90', (ctx) => {
  const avg = (m, coarse) => { let s = 0; for (let k = 1; k <= 40; k++) s += hitsToUseless(m, k, coarse); return s / 40; };
  for (const m of ['log', 'metal']) ctx.diagnostic(`${m}: ${avg(m).toFixed(1)}`);
  for (const [m, want] of [['wood', 25], ['sandbag', 55], ['concrete', 90]]) {
    const got = avg(m);
    ctx.diagnostic(`${m}: ${got.toFixed(1)} · kaba: ${avg(m, true).toFixed(1)}`);
    assert.ok(Math.abs(got - want) < want * 0.15, `${m} ${got}, beklenen ~${want}`);
  }
});

// ---- Dönük siper: covers.js dünya koordinatı alır ----
const TURNS = [0, 0.7, Math.PI / 2, Math.PI];
/** Siperin yerelinden dünyaya */
const world = (c, lx, ly, lz) => v(c.x + lx * Math.cos(c.rot) + lz * Math.sin(c.rot), c.y + ly, c.z - lx * Math.sin(c.rot) + lz * Math.cos(c.rot));
/** Math.random'ı sabitler ki her dönüşte aynı siper kurulsun. */
function seeded(run) { const old = Math.random; Math.random = rng(7); try { return run(); } finally { Math.random = old; } }

test('dönük siperde ışın ve hasar aynı yerel hücreyi vurur, delikten geçer', () => seeded(() => {
  for (const material of ['wood', 'sandbag', 'concrete', 'log', 'metal']) for (const both of [false, true]) {
    let want = null;
    for (const rot of TURNS) for (const face of [1, -1]) {
      Math.random = rng(7);
      const chunks = [], covers = createCovers(new THREE.Scene(), { onChunk: (p) => chunks.push(p.clone()) });
      const c = covers.add({ x: 5, y: 0.2, z: Z, w: W, h: H, material, rot, both }), far = covers.add({ x: 5, y: 0.2, z: Z - 6, w: W, h: H, material, rot });
      const g = c.grid, lx = (4 + 0.5) * g.cw - W / 2, ly = (6 + 0.5) * g.ch; // ortadan uzak hücre: ayna hatası görünsün
      const a = world(c, lx + face * 0.3, ly, face * 3), b = world(c, lx - face * 0.3, ly, -face * 3), hit = covers.raycast(a, b);
      assert.equal(hit.cover, c);
      near(hit.t, (3 - g.depth / 2) / 6);
      covers.damage(hit.point, 0.1, 1);
      const cells = Array.from(g.hp, (hp, i) => hp > 0 ? 0 : i).filter(Boolean);
      assert.ok(cells.some((i) => i % g.nx === 4 && Math.floor(i / g.nx) % g.ny === 6), `${material} ${rot}`);
      if (face > 0) assert.deepEqual(cells, want ??= cells, `${material} rot=${rot}: hücreler dönüşten bağımsız`);
      assert.equal(covers.raycast(world(c, lx, ly, 3), world(c, lx, ly, -3)), null, 'delikten geçer');
      assert.equal(covers.raycast(world(c, lx, ly, -3), world(c, lx, ly, 3)), null, 'arkadan da geçer');
      assert.ok(covers.raycast(world(c, -lx, ly, 3), world(c, -lx, ly, -3)), 'ayna hücresi sağlam');
      assert.equal(covers.integrity(far), 1, 'uzak siper etkilenmez');
      for (const p of chunks) assert.ok(Math.hypot(p.x - hit.point.x, p.z - hit.point.z) < 0.25, 'parça vurulan yerden çıkar');
      covers.update(0.5);
    }
  }
}));

test('çizilen siper dünyada ışının gördüğü yerdedir; iki yüzlüde arka katman da çizilir', () => seeded(() => {
  for (const rot of TURNS) {
    const covers = createCovers(new THREE.Scene()), one = covers.add({ x: 5, y: 0.2, z: Z, w: W, h: H, material: 'concrete', rot }), two = covers.add({ x: 9, y: 0.2, z: Z, w: W, h: H, material: 'concrete', rot, both: true });
    one.mesh.updateMatrixWorld();
    const p = one.mesh.localToWorld(new THREE.Vector3(0.6, 0.5, 0.1)), q = world(one, 0.6, 0.5, 0.1);
    assert.ok(p.distanceTo(q) < 1e-9);
    const back = (c) => { let n = 0; for (let i = 0; i < c.mesh.count; i++) if (c.attrs[2].array[i * 4 + 3] === 0 && c.attrs[0].array[i * 4 + 2] < -0.05) n++; return n; };
    assert.equal(back(two), two.grid.nx * two.grid.ny);
    assert.ok(back(one) < back(two));
  }
}));

test('patlama siperi her açıda aynı uzaklıktan aynı kadar yıpratır', () => {
  for (const out of [0.5, 1.2, 1.6]) {
    const left = TURNS.map((rot) => seeded(() => {
      const covers = createCovers(new THREE.Scene()), c = covers.add({ x: 5, y: 0, z: Z, w: W, h: H, material: 'concrete', rot });
      covers.damage(world(c, 0.2, 0.3, out), 1.4, 6);
      return covers.integrity(c);
    }));
    for (const k of left) near(k, left[0]);
    assert.equal(left[0] < 1, out < 1.5);
  }
});

test('ağaç her yönden vurulur ve merminin gidiş yönüne devrilir', () => seeded(() => {
  for (let k = 0; k < 8; k++) {
    let fell = null;
    const a = k * Math.PI / 4, dx = Math.cos(a), dz = Math.sin(a), covers = createCovers(new THREE.Scene(), { onTopple: (c, x, z, tx, tz) => { fell = [tx, tz]; } });
    const c = covers.add({ x: 2, y: 0, z: -4, w: 0.5, h: 6, material: 'trunk', rot: 1 });
    for (let n = 0; n < 40 && c.grid.broken < 0; n++) covers.damage(covers.raycast(v(2 - dx * 9, 1.4, -4 - dz * 9), v(2 + dx * 9, 1.4, -4 + dz * 9)).point, 0.1, 1);
    for (let n = 0; n < 400 && !fell; n++) covers.update(1 / 30);
    assert.ok(fell[0] * dx + fell[1] * dz > 0.7, `yön ${k}: ${fell}`);
  }
}));
