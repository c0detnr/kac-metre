import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createSpace } from './body.js';
import { TANK, createTank } from './tank.js';

const bounds = { x0: -200, x1: 200, z0: -200, z1: 200 }, DT = 1 / 60;
const box = (x, z, hw, hd, y1 = 3, o = {}) => ({ x, z, hw, hd, rot: 0, y0: -0.3, y1, material: 'concrete', ...o });
function park(solids = [], o = {}) {
  const space = createSpace({ solids, bounds }), tank = createTank({ space, groundY: () => 0, bounds, ...o });
  return Object.assign(tank, { space });
}
const run = (tank, seconds, gas, steer = 0) => { for (let t = 0; t < seconds; t += DT) tank.drive(DT, gas, steer); return tank; };

test('ağır hızlanır, burnunun gösterdiği yöne gider, frenle durur, geri yavaştır', () => {
  const t = park();
  run(t, 1, 1); assert.ok(t.speed > 2 && t.speed < 5, `${t.speed}`);
  run(t, 4, 1); assert.ok(Math.abs(t.speed - TANK.forward) < 0.01 && t.z < -25 && Math.abs(t.x) < 1e-6);
  run(t, 1.5, 0); assert.equal(t.speed, 0);
  run(t, 3, -1); assert.ok(Math.abs(t.speed + TANK.back) < 0.01);
});

test('D sağa döndürür ve durduğu yerde de döner; paletler ters yürür', () => {
  const t = run(park(), 1.5, 0, 1);
  assert.ok(t.yaw > 0.8 && Math.hypot(t.x, t.z) < 0.01 && t.travel[0] > 0 && t.travel[1] < 0);
  run(t, 2, 1); assert.ok(t.x > 2);
});

test('duvar durdurur, gövde içine girmez; eğik gelince duvar boyunca sürtünür', () => {
  let bumped = 0;
  const t = run(park([box(0, -30, 20, 1)], { onBump: (v) => { bumped = v; } }), 8, 1);
  assert.ok(t.z > -30 + 1 + TANK.hd - 0.01 && t.z < -24 && bumped > 5, `${t.z} ${bumped}`);
  const s = park([box(6, 0, 1, 100)]);
  s.yaw = 0.35; run(s, 6, 1);
  assert.ok(s.z < -12 && s.x < 4, `${s.x} ${s.z}`);
});

test('duvara dayalıyken geri çıkabilir ve köşede kilitlenmez', () => {
  const t = run(park([box(0, -12, 20, 1), box(-6, 0, 1, 20)]), 4, 1, -0.4);
  const { x, z } = t;
  run(t, 3, -1); assert.ok(Math.hypot(t.x - x, t.z - z) > 4);
});

test('alçak enkazın üstünden geçer ve kalkar; suya ve ince direğe girmez', () => {
  const t = park([box(0, -15, 0.9, 2.1, 1.24)]);
  let top = 0;
  for (let i = 0; i < 240; i++) { t.drive(DT, 1, 0); top = Math.max(top, Math.abs(t.pitch)); }
  assert.ok(t.z < -20 && top < 0.4);
  const wide = park([box(0, -15, 5, 2.1, 1.2)]); let y = 0;
  for (let i = 0; i < 300; i++) { wide.drive(DT, 1, 0); y = Math.max(y, wide.y); }
  assert.ok(y > 0.3 && wide.z < -22 && Math.abs(wide.y) < 0.05, `${y} ${wide.y}`);
  assert.ok(run(park([box(0, -15, 10, 2, 0.5, { material: 'water' })]), 5, 1).z > -9.5);
  assert.ok(run(park([box(0, -15, 0.11, 0.11, 6, { thin: true })]), 5, 1).z > -11.5);
});

test('eriyen siperi ezer, dünyadan kaldırmayı oyuna bırakır', () => {
  const pressed = [], wall = box(0, -12, 1.2, 0.2, 1.2, { cover: { grid: {} } });
  const t = park([wall], { crush(s) { pressed.push(s); t.space.remove(s); } });
  run(t, 4, 1);
  assert.deepEqual(pressed, [wall]); assert.ok(t.z < -15);
});

test('dik yamaca çıkmaz, eğimde gövde eğilir', () => {
  const cliff = createTank({ space: createSpace({ bounds }), groundY: (x, z) => (z < -10 ? 5 : 0), bounds });
  run(cliff, 5, 1); assert.ok(cliff.z > -11);
  const slope = createTank({ space: createSpace({ bounds }), groundY: (x, z) => -z * 0.2, bounds });
  run(slope, 3, 1); assert.ok(Math.abs(slope.pitch - Math.atan(0.2)) < 0.02 && slope.z < -8);
});

test('kule sınırlı hızla döner, namlu gösterilen noktaya bakar, gövde dönükken de', () => {
  const t = park(), goal = new Vector3(40, 3, -25), from = new Vector3(), dir = new Vector3();
  t.yaw = 2; t.drive(DT, 0, 0); t.aimAt(goal, DT);
  assert.ok(!t.steady && Math.abs(t.turret) <= TANK.traverse * DT + 1e-9);
  for (let i = 0; i < 240; i++) t.aimAt(goal, DT);
  t.muzzle(from, dir);
  assert.ok(t.steady && dir.angleTo(goal.clone().sub(from)) < 0.015, `${dir.angleTo(goal.clone().sub(from))}`);
  assert.ok(Math.abs(from.distanceTo(new Vector3(t.x, 2.1, t.z)) - 5.9) < 1);
});

test('mermi gövdeye değer, yanından geçen değmez', () => {
  const t = park(); t.yaw = Math.PI / 2; t.drive(DT, 0, 0);
  const hit = t.hitTest(new Vector3(-20, 1, 0), new Vector3(20, 1, 0));
  assert.ok(Math.abs(hit.t - (20 - TANK.hd) / 40) < 0.01);
  assert.equal(t.hitTest(new Vector3(-20, 1, 4), new Vector3(20, 1, 4)), null);
  assert.equal(t.hitTest(new Vector3(-20, 1, 0), new Vector3(-10, 1, 0)), null);
  assert.ok(t.gap(5, 0) > 1.3 && t.gap(1, 1) < 0);
});

test('boş yanından indirir, duvar varsa öteki yanı seçer, her yan kapalıysa indirmez', () => {
  const t = park(); let out = t.exit(0.35);
  assert.ok(t.gap(out.x, out.z) > 0.35);
  const left = park([box(-2.6, 0, 0.4, 6)]); out = left.exit(0.35); assert.ok(out.x > 0);
  assert.equal(park([box(-2.4, 0, 0.4, 6), box(2.4, 0, 0.4, 6), box(0, -4.2, 3, 0.4), box(0, 4.2, 3, 0.4)]).exit(0.35), null);
});

test('boş yere yerleşir; park edince katıdır, sürülürken değildir', () => {
  const walls = Array.from({ length: 12 }, (_, i) => box(-60 + i * 11, 20, 3, 8)), t = park(walls);
  for (let i = 0; i < 20; i++) {
    assert.ok(t.settle({ x: 0, z: 20 }, [8, 22]));
    assert.ok(Math.hypot(t.x, t.z - 20) < 22.1 && walls.every((w) => t.space.near(t.x, t.z, 1.9, []).indexOf(w) < 0));
    assert.ok(t.space.raycast({ x: t.x, y: 20, z: t.z }, { x: t.x, y: 0, z: t.z }));
  }
  t.park(false); assert.equal(t.space.raycast({ x: t.x, y: 20, z: t.z }, { x: t.x, y: 0, z: t.z }), null);
});
