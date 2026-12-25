import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpace } from './body.js';
import { FPV, createFlight } from './drone.js';

const bounds = { x0: -150, x1: 150, z0: -150, z1: 150 }, DT = 1 / 60, body = { x: 0, y: 0, z: 0 };
const box = (x, z, hw, hd, y0 = 0, y1 = 3, o = {}) => ({ x, z, hw, hd, rot: 0, y0, y1, material: 'concrete', ...o });
const launch = (solids = []) => createFlight({ space: createSpace({ solids, bounds }), groundY: () => 0, bounds, from: { x: 0, y: 0.3, z: 0 }, yaw: 0 });
function fly(d, seconds, gas = 0, tilt = 0) {
  for (let t = 0; t < seconds; t += DT) { const end = d.update(DT, 0, t < DT ? tilt : 0, gas, body); if (end) return { end, t }; }
  return { end: null, t: seconds };
}

test('dikine kalkar: önündeki siperi aşar, sonra baktığı yöne akar', () => {
  const d = launch([box(0, -0.7, 1, 0.2, 0, 1.2, { cover: {} })]);
  assert.equal(fly(d, 3).end, null);
  assert.ok(d.y > 1.8 && d.z < -15, `${d.y} ${d.z}`);
});

test('W hızlandırır, S yavaşlatır', () => {
  const run = (gas) => { const d = launch(); fly(d, 3, gas); return d.speed; };
  assert.ok(run(-1) < 7.5 && run(0) > 12 && run(1) > 19);
});

test('duvardan ve siperden geçmez, en hızlıyken de', () => {
  for (const o of [{}, { cover: {} }]) {
    const d = launch([box(0, -30, 10, 0.05, 0, 6, o)]), { end } = fly(d, 10, 1);
    assert.equal(end, 'hit'); assert.ok(d.z > -30 && d.z < -29, `${d.z}`);
  }
});

test('yere çarpar; tavan altında kalkınca patlamaz', () => {
  assert.equal(fly(launch(), 10, 0, -0.6).end, 'hit');
  const d = launch([box(0, 0, 8, 8, 1.8, 2)]);
  assert.equal(fly(d, 1).end, null); assert.ok(d.y < 1.8);
});

test('uzakta ve pil bitince yayın kopar, duvar arkasında zayıflar', () => {
  const away = launch(), lost = fly(away, 30, 1);
  assert.equal(lost.end, 'lost'); assert.ok(away.z < -70 && away.z > -96, `${away.z}`);
  const slow = launch(); let end = null, t = 0;
  while (!end) { end = slow.update(DT, 0.03, 0, -1, body); t += DT; } // daire çizer
  assert.equal(end, 'lost'); assert.ok(Math.abs(t - FPV.battery) < 1.5, `${t}`);
  const open = launch(), shut = launch([box(0, -6, 5, 0.1, 0, 1.9)]);
  fly(open, 2); fly(shut, 2);
  assert.ok(shut.signal <= open.signal);
});

test('iki mermide düşer', () => { const d = launch(); assert.equal(d.hurt(), false); assert.equal(d.hurt(), true); });
