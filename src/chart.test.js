import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarks } from './chart.js';

test('düşman işareti son yerinde kalır, süresi dolunca ve ölünce silinir', () => {
  const m = createMarks(3), a = { x: 1, z: 2 }, b = { x: 5, z: 6 }, seen = [];
  m.spot(a); m.spot(b);
  a.x = 40; m.update(1); // görülmeden yürüyen düşman izlenmez
  m.each((x, z) => seen.push([x, z]));
  assert.deepEqual(seen, [[1, 2], [5, 6]]);
  b.dead = true; m.update(0.1); assert.equal(m.size, 1);
  m.spot(a); m.update(2.9); assert.equal(m.size, 1); // yeniden ateş süreyi baştan başlatır
  m.update(0.2); assert.equal(m.size, 0);
});
