import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace } from './pace.js';

/** Kare süresi piksel sayısıyla büyüyen, 60 Hz'e kilitli ekran. */
function run(pace, seconds, cost) {
  let changes = 0;
  for (let t = 0; t < seconds * 1000;) { const ms = Math.max(16.7, cost * pace.ratio ** 2); t += ms; if (pace.update(ms)) changes++; }
  return changes;
}

test('hızlı kartta çözünürlük düşmez, tek takılma sayılmaz', () => {
  const p = createPace(); run(p, 2, 5); p.update(900);
  assert.equal(run(p, 60, 5), 0); assert.equal(p.ratio, 1.5);
});

test('yavaş kartta kademeli iner, 1 altına inmez; yük kalkınca geri çıkar, gidip gelmez', () => {
  const p = createPace(); run(p, 20, 30); assert.equal(p.ratio, 1);
  run(p, 300, 5); assert.equal(p.ratio, 1.5);
  const q = createPace(); run(q, 60, 14); assert.ok(q.ratio > 1 && q.ratio < 1.5);
  assert.ok(run(q, 600, 14) <= 10);
});

test('kart yetişmeyince biriken takılmalar da sayılır', () => {
  const p = createPace(); for (let i = 0; i < 600; i++) p.update(i % 20 ? 16.7 : 350);
  assert.equal(p.ratio, 1);
});
