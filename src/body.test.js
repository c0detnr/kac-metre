import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpace } from './body.js';

const R = 0.35, DT = 1 / 30, RUN = 5.2 * DT;
const bounds = { x0: -20, x1: 20, z0: -20, z1: 20 };
const box = (x, z, hw, hd, o = {}) => ({ x, z, hw, hd, rot: 0, y0: 0, y1: 3, material: 'concrete', ...o });
const space = (...solids) => createSpace({ solids, bounds });
const at = (x, z, y = 0) => ({ x, y, z });
const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };

test('asker duvar boyunca kayar, parçalı duvarın ek yerine takılmaz', () => {
  const s = space(box(-2, 0, 2, 0.06), box(2, 0, 2, 0.06)), p = at(-3, 1);
  for (let i = 0; i < 50; i++) s.move(p, RUN * Math.SQRT1_2, -RUN * Math.SQRT1_2, R, 0);
  near(p.x, -3 + 50 * RUN * Math.SQRT1_2, 0.01); near(p.z, 0.41);
});

test('dış köşeyi döner, iç köşede kıpırdamadan durur', () => {
  const s = space(box(0, 0, 1, 1)), p = at(0.9, 3);
  for (let i = 0; i < 60; i++) s.move(p, RUN * 0.2, -RUN, R, 0);
  assert.ok(p.z < -1.5, `köşede kaldı: ${p.x}, ${p.z}`);
  for (const [rot, turn] of [[0, Math.PI / 2], [0.4, Math.PI / 2], [0.4, 1], [0, 0.5], [0.3, 2.4]]) {
    const wall = (a) => box(3 * Math.cos(a), -3 * Math.sin(a), 3, 0.06, { rot: a }), c = space(wall(rot), wall(rot + turn));
    const mid = rot + turn / 2, q = at(4 * Math.cos(mid), -4 * Math.sin(mid)), seen = [];
    for (let i = 0; i < 150; i++) { c.move(q, -RUN * Math.cos(mid + 0.2), RUN * Math.sin(mid + 0.2), R, 0); seen.push(q.x, q.z); }
    for (let i = 240; i < seen.length; i += 2) { near(seen[i], q.x); near(seen[i + 1], q.z); }
    assert.ok(c.open(q.x, q.z, R - 1e-3, 0), 'köşede duvara girdi');
  }
});

test('hiçbir açıda ve hızda ince duvardan ya da sınırdan geçmez', () => {
  const rnd = rng(7);
  for (let n = 0; n < 400; n++) {
    const rot = rnd() * 6.28, s = space(box(0, 0, 60, 0.06, { rot })), nx = Math.sin(rot), nz = Math.cos(rot);
    const p = at(nx * 0.5, nz * 0.5), a = rnd() * 6.28, speed = n % 10 ? RUN : 6;
    for (let i = 0; i < 60; i++) {
      s.move(p, Math.cos(a) * speed, Math.sin(a) * speed, R, 0);
      assert.ok(p.x * nx + p.z * nz > 0.4 || Math.max(Math.abs(p.x), Math.abs(p.z)) > 19.6, 'duvarı geçti');
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) <= 20 - R + 1e-9, 'sınırı geçti');
    }
  }
});

test('0.8 m aralıktan geçer, 0.6 m aralıktan geçemez, araya sıkışmaz', () => {
  for (const [gap, through] of [[0.8, true], [0.6, false]]) for (const rot of [0, 0.5]) {
    const c = Math.cos(rot), n = Math.sin(rot), off = 2 + gap / 2;
    const s = space(box(off * c, -off * n, 2, 0.06, { rot }), box(-off * c, off * n, 2, 0.06, { rot })), p = at(2 * n, 2 * c);
    for (let i = 0; i < 40; i++) s.move(p, -RUN * n, -RUN * c, R, 0);
    assert.equal(p.x * n + p.z * c < -1, through, `${gap} m`);
    for (let i = 0; i < 40; i++) s.move(p, RUN * n, RUN * c, R, 0);
    assert.ok(p.x * n + p.z * c > 1.9, 'geri dönemedi');
  }
});

test('gövde yüksekliğine değmeyen katı yürümeyi kesmez', () => {
  const s = space(box(0, 0, 1, 1, { y0: 2, y1: 3 }), box(5, 0, 1, 1, { y0: -4, y1: 0 }));
  assert.ok(s.open(0, 0, R, 0)); assert.ok(!s.open(0, 0, R, 0.5));
  assert.ok(s.open(5, 0, R, 0)); assert.ok(!s.open(5, 0, R, -1));
});

test('katının içinde doğan asker en yakın yüzden çıkar; add, remove ve near', () => {
  const b = box(2, 2, 3, 0.5, { rot: 0.7 }), s = space(b), p = at(2, 2.1), out = [];
  assert.ok(s.push(p, R, 0)); assert.ok(s.open(p.x, p.z, R, 0));
  assert.deepEqual(s.near(2, 2, 0.1, out), [b]);
  assert.equal(s.near(2 + 3.2 * Math.cos(0.7), 2 - 3.2 * Math.sin(0.7), 0.1, out).length, 0);
  assert.equal(s.near(2 + 3.05 * Math.cos(0.7), 2 - 3.05 * Math.sin(0.7), 0.1, out).length, 1);
  s.remove(b); s.remove(b); assert.equal(s.near(2, 2, 5, out).length, 0);
  s.add(b); s.add(b); assert.equal(s.near(2, 2, 5, out).length, 1);
});

test('ışın: düz ve dönük kutu, üst yüz, siper süzgeci, kısa ışın, içeriden başlangıç', () => {
  const wall = box(0, -5, 2, 0.5), bag = box(0, -2, 1, 0.2, { y1: 1, cover: {} }), s = space(wall, bag);
  let h = s.raycast(at(0, 0, 0.5), at(0, -10, 0.5));
  assert.equal(h.solid, wall); near(h.t, 0.45); near(h.nz, 1); near(h.nx, 0);
  h = s.raycast(at(0, 0, 0.5), at(0, -10, 0.5), { covers: true });
  assert.equal(h.solid, bag); near(h.t, 0.18);
  assert.equal(s.raycast(at(0, 0, 1.2), at(0, -4, 1.2), { covers: true }), null);
  assert.equal(s.raycast(at(0, 0, 3.1), at(0, -10, 3.1)), null);
  h = s.raycast(at(0, -5, 5), at(0, -5, 1)); near(h.t, 0.5); near(h.ny, 1); near(h.nx, 0);
  assert.equal(s.raycast(at(0, -5, 1), at(0, 0, 1)).t, 0);
  const r = space(box(0, 0, 1, 1, { rot: Math.PI / 4 }));
  h = r.raycast(at(-5, 0.5, 1), at(5, 0.5, 1)); near(h.t, (5 - Math.SQRT2 + 0.5) / 10); near(h.nx, -Math.SQRT1_2); near(h.nz, Math.SQRT1_2);
});

test('ızgaralı ışın kaba örneklemeyle aynı sonucu verir', () => {
  const rnd = rng(3), solids = Array.from({ length: 80 }, () => box(rnd() * 50 - 25, rnd() * 50 - 25, 0.1 + rnd() * 3, 0.1 + rnd(), { rot: rnd() * 6.28 }));
  const all = space(...solids), single = solids.map((b) => space(b));
  for (let i = 0; i < 2000; i++) {
    const a = at(rnd() * 60 - 30, rnd() * 60 - 30, rnd() * 4), b = at(rnd() * 60 - 30, rnd() * 60 - 30, rnd() * 4);
    let best = Infinity;
    for (const s of single) best = Math.min(best, s.raycast(a, b)?.t ?? Infinity);
    assert.equal(all.raycast(a, b)?.t ?? Infinity, best);
  }
});

test('duvar siperi: durulan yer, eksenler, yükseklik ve bakış yönü', () => {
  const s = space(box(0, 0, 3, 0.2)), c = s.findCover(at(1, 2), 0);
  near(c.x, 1); near(c.z, 0.65); near(c.nz, 1); near(c.tx, 1); near(c.tz, 0);
  assert.equal(c.tall, true); assert.equal(c.edge, 0); near(c.min, -3, 0.01); near(c.max, 3, 0.01);
  assert.equal(s.findCover(at(1, 2), Math.PI), null, 'arkadaki siper');
  assert.equal(s.findCover(at(1, 4), 0), null, 'uzaktaki siper');
  assert.ok(s.findCover(at(-1, 0.6), Math.PI / 2), 'duvarın dibinde, boyunca bakarken');
  const back = s.findCover(at(1, -2), Math.PI); near(back.z, -0.65); near(back.tx, -1);
  const turned = space(box(0, 0, 3, 0.2, { rot: 0.6 })).findCover(at(2 * Math.sin(0.6), 2 * Math.cos(0.6)), -0.6);
  near(turned.x, 0.65 * Math.sin(0.6)); near(turned.z, 0.65 * Math.cos(0.6));
});

test('ağaç, alçak torba ve siper sayılmayan yüzler', () => {
  const tree = space(box(0, 0, 0.2, 0.2, { thin: true, rot: 0.3 })).findCover(at(1.5, 1.5), -Math.PI / 4);
  near(tree.nx, Math.SQRT1_2); near(tree.nz, Math.SQRT1_2); assert.equal(tree.tall, true); assert.notEqual(tree.edge, 0);
  assert.ok(tree.max - tree.min < 0.6);
  const bag = space(box(0, 0, 0.9, 0.15, { y1: 1.1, cover: {} })).findCover(at(0, 2), 0);
  assert.equal(bag.tall, false); assert.equal(bag.edge, 0);
  assert.equal(space(box(0, 0, 0.9, 0.15, { y1: 0.7 })).findCover(at(0, 2), 0), null, 'çok alçak');
  assert.equal(space(box(0, 0, 0.2, 0.2)).findCover(at(0, 2), 0), null, 'çok dar');
  assert.equal(space(box(0, 0, 2, 0.2, { y0: 2, y1: 3 })).findCover(at(0, 2), 0), null, 'kapı üstü');
  assert.ok(space(box(0, 0, 2, 0.2, { y0: 4, y1: 5 })).findCover(at(0, 2, 4), 0), 'yüksek zemin');
});

test('yakınlık ve bakış birlikte puanlanır', () => {
  const left = box(-1.6, 0, 0.5, 0.2), right = box(1.6, 0, 0.5, 0.2), s = space(left, right);
  assert.equal(s.findCover(at(0, 1.5), -0.7).solid, left);
  assert.equal(s.findCover(at(0, 1.5), 0.7).solid, right);
  const far = box(0, -1, 2, 0.2, { y1: 1 });
  assert.equal(space(box(0, 0.5, 0.5, 0.2, { y1: 1 }), far).findCover(at(0, 2), 0).solid === far, false, 'yakındaki öncelikli');
});

test('dolu yer ve duvar ardındaki siper seçilmez', () => {
  const wall = box(0, 0, 0.5, 0.2), crate = box(0, 0.7, 0.5, 0.4, { y1: 0.6 });
  assert.equal(space(wall, crate).findCover(at(0, 2.2), 0), null, 'önü dolu');
  const fence = box(0, 1, 5, 0.06, { y1: 0.6 });
  assert.equal(space(wall, fence).findCover(at(0, 2), 0), null, 'araya çit giriyor');
});

test('kayma uçta durur, asker yarı yarıya siperde kalır', () => {
  const s = space(box(0, 0, 3, 0.2)), c = s.findCover(at(0, 2), 0);
  for (let i = 0; i < 200; i++) s.slide(c, 0.05);
  near(c.along, 3, 0.01); near(c.x, 3, 0.01); near(c.z, 0.65); assert.equal(c.edge, 1);
  s.slide(c, -0.5); assert.equal(c.edge, 0);
  s.slide(c, -100); near(c.x, -3, 0.01); assert.equal(c.edge, -1);
});

test('iç köşede kayma duvara girmez ve uç sayılmaz', () => {
  const s = space(box(0, 0, 3, 0.2), box(3, 2, 0.2, 2)), c = s.findCover(at(1.5, 2), 0.3);
  near(c.z, 0.65); s.slide(c, 10); near(c.x, 2.8 - R, 0.01); assert.equal(c.edge, 0);
  assert.ok(s.open(c.x, c.z, R, 0));
});

test('pencere ve ek yeri boyunca kayar, kapıda durur; yıkılan parçaya geçmez', () => {
  const left = box(-2, 0, 1, 0.1), sill = box(0, 0, 1, 0.1, { y1: 1 }), lintel = box(0, 0, 1, 0.1, { y0: 2.1 }), right = box(1.75, 0, 0.75, 0.1);
  const s = space(left, sill, lintel, right, box(5, 0, 1.5, 0.1)), c = s.findCover(at(-2, 1.5), 0);
  near(c.min, -1, 0.01); near(c.max, 4.5, 0.01);
  s.slide(c, 2); assert.equal(c.solid, sill); assert.equal(c.tall, false);
  s.slide(c, 9); assert.equal(c.solid, right); assert.equal(c.tall, true); near(c.x, 2.5, 0.01); assert.equal(c.edge, 1);
  s.remove(sill); s.slide(c, -2.4); near(c.x, 2.5, 0.01);
});

test('su yürümeyi keser, siper olmaz ve mermiyi durdurmaz; lento yalnız mermiyi keser', () => {
  const s = space(box(0, 0, 5, 1, { material: 'water', y0: -3, y1: 1 }), box(0, 5, 2, 0.1, { y0: 2.1 }));
  assert.ok(!s.open(0, 0, R, 0)); assert.equal(s.findCover(at(0, 2), 0), null);
  assert.equal(s.raycast(at(0, 3, 0.5), at(0, -3, 0.5)), null);
  assert.ok(s.open(0, 5, R, 0)); assert.ok(s.raycast(at(0, 6, 2.5), at(0, 4, 2.5)));
});
