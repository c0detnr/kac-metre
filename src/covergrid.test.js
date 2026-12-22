import test from 'node:test';
import assert from 'node:assert/strict';
import { CoverGrid, CELL } from './covergrid.js';

const W = 10 * CELL, H = 9 * CELL;
// Aynı sonucu veren küçük rastgele üreteç (mulberry32)
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const make = (material, seed = 1, o = {}) => new CoverGrid({ x: 5, y: 1, w: W, h: H, material, random: rng(seed), ...o });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const rowY = (g, iy) => g.y0 + (iy + 0.5) * g.ch;
function clearCell(g, ix, iy) {
  for (let iz = 0; iz < g.nz; iz++) { const i = g.index(ix, iy, iz); if (g.hp[i] > 0) { g.hp[i] = 0; g.cols[iy * g.nx + ix]--; g.count--; } }
}

test('eksene paralel ışın iki yönden de kenarda durur', () => {
  const g = make('wood');
  near(g.raycast(0, 1.5, 10, 1.5), (5 - W / 2) / 10);
  near(g.raycast(10, 1.5, 0, 1.5), (5 - W / 2) / 10);
  near(g.raycast(5, 3, 5, 1.2), (3 - 1 - H) / 1.8);
  assert.equal(g.raycast(5, 3, 5, 2.5), -1, 'kısa ışın ulaşmaz');
  assert.equal(g.raycast(0, 1 + H + 0.01, 10, 1 + H + 0.01), -1, 'üstten geçer');
  assert.equal(g.raycast(0, 0.9, 10, 0.9), -1, 'alttan geçer');
  assert.equal(g.raycast(0, 3, 0, 0), -1, 'yandan dikey geçer');
});

test('hücre sınırında ve çapraz ışında doğru hücre bulunur', () => {
  const g = make('concrete', 1, { x: W / 2, y: 0 });
  for (let k = 0; k < g.ny; k++) assert.ok(g.raycast(-1, k * g.ch, 3, k * g.ch) >= 0, `satır çizgisi ${k}`);
  assert.equal(g.raycast(-1, g.h, 3, g.h), -1, 'üst kenar siperin dışıdır');
  for (let k = 0; k < g.nx; k++) assert.ok(g.raycast(k * g.cw, 3, k * g.cw, -1) >= 0, `sütun çizgisi ${k}`);
  // Tam köşeden giren 45 derecelik ışın
  near(g.raycast(-1, -1, 1, 1), 0.5);
  // İçeriden başlayan ışın hemen durur
  assert.equal(g.raycast(0.5, 0.5, 5, 0.5), 0);
});

test('ışın kaba örneklemeyle aynı sonucu verir', () => {
  const r = rng(7), g = make('concrete', 7, { x: 0, y: 0 });
  for (let n = 0; n < 35; n++) clearCell(g, Math.floor(r() * g.nx), Math.floor(r() * g.ny));
  for (let n = 0; n < 400; n++) {
    const a = [-2, r() * 2 - 0.5], b = [2, r() * 2 - 0.5], t = g.raycast(...a, ...b);
    let want = -1;
    for (let s = 0; s <= 8000 && want < 0; s++) {
      const u = s / 8000, ix = Math.floor((a[0] + 4 * u - g.x0) / g.cw), iy = Math.floor((a[1] + (b[1] - a[1]) * u) / g.ch);
      if (ix >= 0 && iy >= 0 && ix < g.nx && iy < g.ny && g.cols[iy * g.nx + ix]) want = u;
    }
    if (want < 0) continue; // örnekleme köşe sıyırmasını kaçırabilir
    assert.ok(t >= 0 && t <= want + 1e-9 && want - t < 0.04, `t=${t} beklenen=${want}`);
  }
});

test('mermi ancak tüm z katmanları boşsa delikten geçer', () => {
  const g = make('wood'), y = rowY(g, 5);
  for (let ix = 0; ix < g.nx; ix++) clearCell(g, ix, 5);
  assert.equal(g.raycast(0, y, 10, y), -1);
  assert.equal(g.blocks(y), false);
  assert.equal(g.blocks(rowY(g, 4)), true);
  assert.ok(g.raycast(0, rowY(g, 4), 10, rowY(g, 4)) > 0);
  g.hp[g.index(3, 5, 2)] = 1; g.cols[5 * g.nx + 3]++;
  near(g.raycast(0, y, 10, y), (g.x0 + 3 * g.cw) / 10);
});

test('hasar yereldir, integrity düşer, patlama siperi yok eder', () => {
  const g = make('concrete'), y = rowY(g, 4);
  assert.equal(g.integrity(), 1);
  assert.equal(g.damage(20, y, 0.1, 1), false, 'uzak isabet dokunmaz');
  for (let n = 0; n < 4; n++) g.damage(g.x0, y, 0.1, 1);
  assert.ok(g.integrity() < 1 && g.integrity() > 0.9);
  assert.ok(g.solid(9, 4, 0));
  let solid = 0;
  for (const hp of g.hp) if (hp > 0) solid++;
  assert.equal(solid, g.count);
  assert.equal(g.cols.reduce((a, b) => a + b), g.count);
  g.damage(5, 1.4, 2, 8);
  assert.ok(g.integrity() < 0.1, `patlama sonrası ${g.integrity()}`);
});

test('taşıyıcının tutamadığı boşlukta üst kısım düşer', () => {
  const g = make('wood');
  for (const iy of [3, 4]) for (let ix = 0; ix < g.nx; ix++) clearCell(g, ix, iy);
  g.damage(g.x0, rowY(g, 1), 0.01, 1);
  assert.equal(g.fallen.length, 0, 'iki satırlık boşluğu dikme taşır');
  for (let ix = 0; ix < g.nx; ix++) clearCell(g, ix, 5);
  g.damage(g.x0, rowY(g, 0), 0.01, 1);
  assert.equal(g.fallen.length, g.nx * 3 * g.nz);
  assert.equal(g.blocks(rowY(g, 7)), false);
});

test('kum torbası silinmez, aşağı çöker', () => {
  const g = make('sandbag');
  for (let ix = 0; ix < g.nx; ix++) clearCell(g, ix, 4);
  const n = g.count;
  assert.ok(g.slump() > 0);
  assert.equal(g.count, n);
  assert.equal(g.blocks(rowY(g, 4)), true);
  assert.equal(g.blocks(rowY(g, 8)), false, 'boyu kısaldı');
  assert.equal(new Set(g.src).size, g.total, 'hücre kimlikleri benzersiz');
  assert.equal(g.slump(), 0);
});

function hitsToUseless(material, seed) {
  const r = rng(seed), g = make(material, seed, { x: 0, y: 0 });
  let hits = 0;
  for (let n = 0; n < 2000 && g.integrity() > 0.4; n++) {
    const y = 0.1 + r() * (H - 0.1), t = g.raycast(-5, y, 5, y + (r() - 0.5) * 0.3);
    if (n % 3 === 0) g.slump();
    if (t < 0) continue;
    hits++;
    g.damage(-5 + 10 * t, y, 0.1, 1);
  }
  return hits;
}

test('denge: tahta ~12, torba ~30, beton ~60 isabet', (ctx) => {
  for (const [material, want] of [['wood', 12], ['sandbag', 30], ['concrete', 60]]) {
    let sum = 0;
    for (let s = 1; s <= 40; s++) sum += hitsToUseless(material, s);
    const avg = sum / 40;
    ctx.diagnostic(`${material}: ${avg.toFixed(1)}`);
    assert.ok(Math.abs(avg - want) < want * 0.15, `${material} ${avg}, beklenen ~${want}`);
  }
});
