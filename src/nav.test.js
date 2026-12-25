import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpace } from './body.js';
import { createNav } from './nav.js';

const R = 0.35;
const bounds = { x0: -20, x1: 20, z0: -20, z1: 20 }, big = { x0: -70, x1: 70, z0: -60, z1: 60 };
const box = (x, z, hw, hd, o = {}) => ({ x, z, hw, hd, rot: 0, y0: 0, y1: 3, material: 'concrete', ...o });
const at = (x, z) => ({ x, y: 0, z });
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const make = (solids, b = bounds, o) => { const space = createSpace({ solids, bounds: b }); return { space, nav: createNav({ space, bounds: b, ...o }) }; };

// Örnekler arası sapma payı 4 cm; kalanını yürürken body kaydırır.
function check(space, p, from, to) {
  assert.ok(p, 'yol yok');
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let k = 0; k <= n; k++) assert.ok(space.open(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n, R - 0.04, 0), `duvara giriyor: ${a.x},${a.z} → ${b.x},${b.z}`);
  }
  const w = { ...from };
  for (const q of p) for (let i = 0; i < 2000 && Math.hypot(q.x - w.x, q.z - w.z) > 0.1; i++) {
    const d = Math.hypot(q.x - w.x, q.z - w.z), s = Math.min(d, 5.2 / 30);
    space.move(w, (q.x - w.x) / d * s, (q.z - w.z) / d * s, R, 0);
  }
  assert.ok(Math.hypot(w.x - to.x, w.z - to.z) < 0.15, 'asker yolu yürüyemedi');
}
const length = (p) => p.reduce((s, q, i) => s + (i ? Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);
// Kapısı `gap` genişliğinde, haritayı bölen duvar
const divide = (x, z, rot, gap) => [1, -1].map((s) => { const o = s * (30 + gap / 2); return box(x + o * Math.cos(rot), z - o * Math.sin(rot), 30, 0.06, { rot }); });

test('açık alanda yol tek doğru, duvarda köşeden döner', () => {
  const { nav } = make([]);
  assert.deepEqual(nav.path(at(-10.3, 3.1), at(12.7, -8.2)), [{ x: -10.3, z: 3.1 }, { x: 12.7, z: -8.2 }]);
  const w = make([box(0, 0, 5, 0.06)]), a = at(0, 4), b = at(0, -4), p = w.nav.path(a, b);
  check(w.space, p, a, b);
  assert.ok(p.length <= 5 && length(p) < 14.5, `${p.length} nokta, ${length(p)} m`);
});

test('0.9 m kapı hücreyle hizasız ve dönük olsa da bulunur', () => {
  const rnd = rng(5);
  for (let i = 0; i < 60; i++) {
    const x = rnd() * 10 - 5, z = rnd() * 10 - 5, rot = i % 3 ? rnd() * 3.14 : 0, { space, nav } = make(divide(x, z, rot, 0.9));
    const a = at(x + 6 * Math.sin(rot), z + 6 * Math.cos(rot)), b = at(x - 6 * Math.sin(rot), z - 6 * Math.cos(rot));
    check(space, nav.path(a, b), a, b);
  }
  assert.equal(make(divide(0.3, 0.2, 0.4, 0.6)).nav.path(at(3, 6), at(-3, -6)), null, '0.6 m kapı');
});

test('kapalı alana yol yok; refresh yıkılan ve eklenen duvarı görür', () => {
  const wall = box(0, 3, 3, 0.1), { space, nav } = make([wall, box(0, -3, 3, 0.1), box(3, 0, 0.1, 3), box(-3, 0, 0.1, 3)]);
  const a = at(0, 10), b = at(0.2, 0.3);
  assert.equal(nav.path(a, b), null); assert.equal(nav.path(b, a), null);
  space.remove(wall); nav.refresh(0, 3, 3); check(space, nav.path(a, b), a, b);
  space.add(wall); nav.refresh(0, 3, 3); assert.equal(nav.path(a, b), null);
});

test('yerel refresh baştan kurmakla aynı yolları verir', () => {
  const rnd = rng(9), some = Array.from({ length: 60 }, () => box(rnd() * 36 - 18, rnd() * 36 - 18, 0.3 + rnd() * 2, 0.2, { rot: rnd() * 3.14 }));
  const live = make(some), gone = some.splice(0, 20);
  for (const s of gone) { live.space.remove(s); live.nav.refresh(s.x, s.z, Math.hypot(s.hw, s.hd)); }
  const fresh = make(some);
  for (let i = 0; i < 200; i++) {
    const a = at(rnd() * 38 - 19, rnd() * 38 - 19), b = at(rnd() * 38 - 19, rnd() * 38 - 19);
    assert.deepEqual(live.nav.path(a, b), fresh.nav.path(a, b));
  }
});

test('dolu uç en yakın boş yere oturur, out yeniden kullanılır', () => {
  const { space, nav } = make([box(0, 0, 2, 2)]), out = [], a = at(8, 0), p = nav.path(a, at(1.5, 0), out), first = out[0];
  assert.equal(p, out);
  const end = p.at(-1); assert.ok(space.open(end.x, end.z, R, 0)); assert.ok(Math.hypot(end.x - 2.35, end.z) < 0.25, `${end.x}, ${end.z}`);
  assert.equal(nav.free(1.5, 0), false); assert.equal(nav.free(8, 0), true); assert.equal(nav.free(19.9, 0), false);
  nav.path(at(-8, 0), a, out); assert.equal(out[0], first);
  assert.ok(nav.path(at(99, 0), a), 'harita dışı içeri oturur');
});

test('köprü altındaki ayak, groundY verilince yolu kesmez', () => {
  const pier = box(0, 0, 25, 1, { y0: -4, y1: 2 });
  assert.equal(make([pier]).nav.path(at(0, 8), at(0, -8)), null);
  assert.ok(make([pier], bounds, { groundY: () => 2 }).nav.path(at(0, 8), at(0, -8)));
});

test('rastgele şehirde yollar yürünür, en kötü çağrı süresi sınırda', (t) => {
  const rnd = rng(11), solids = Array.from({ length: 700 }, () => box(rnd() * 140 - 70, rnd() * 120 - 60, 0.3 + rnd() * 3, 0.1 + rnd() * 0.4, { rot: rnd() * 3.14 }));
  const t0 = performance.now(), { space, nav } = make(solids, big), build = performance.now() - t0, out = [], times = [];
  const spot = () => { for (;;) { const p = at(rnd() * 138 - 69, rnd() * 118 - 59); if (nav.free(p.x, p.z)) return p; } };
  let found = 0;
  for (let i = 0; i < 600; i++) {
    const a = spot(), b = spot(), s = performance.now(), p = nav.path(a, b, out);
    times.push(performance.now() - s);
    if (p) { found++; if (i < 150) check(space, p, a, b); }
  }
  times.sort((x, y) => x - y);
  t.diagnostic(`kurulum ${build.toFixed(0)} ms, bulunan ${found}/600, ortanca ${times[300].toFixed(2)} ms, %99 ${times[594].toFixed(2)} ms, en çok ${times[599].toFixed(2)} ms`);
  assert.ok(found > 500);
  assert.ok(times[594] < 6, `yavaş: ${times[594]} ms`); // hedef 3 ms; pay, dolu test makinesi için
});
