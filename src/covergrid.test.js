import test from 'node:test';
import assert from 'node:assert/strict';
import { CoverGrid, TrunkGrid } from './covergrid.js';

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
