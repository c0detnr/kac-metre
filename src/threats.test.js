import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createThreats } from './threats.js';

function field(max) {
  const blasts = [], pans = [], spots = { n: 0 }, noop = () => {};
  const threats = createThreats({
    scene: new THREE.Scene(), groundY: () => 0, fx: { smoke: noop, tracer: noop }, render: { horizon: noop },
    audio: { drone: () => ({ set: (x) => pans.push(x), stop: noop }), impact: (m, x) => pans.push(x), whistle: (x) => pans.push(x) },
    onBlast: (pos, kind) => blasts.push({ x: pos.x, z: pos.z, kind }), onSpot: () => { spots.n++; }, max,
  });
  const run = (seconds, me, until = () => false) => { for (let t = 0; t < seconds && !until(); t += 1 / 30) threats.update(1 / 30, t, me); };
  return { threats, blasts, pans, spots, run };
}

test('dron eski haritada karşıdan, serbest alanda bakışın kenarından gelip oyuncunun üstüne bırakır', () => {
  let edge = 0;
  for (let k = 0; k < 60; k++) {
    const { threats, blasts, run } = field(), old = k < 10, yaw = k * 0.9;
    const me = old ? { x: 80, y: 0 } : { x: 30, y: 0, z: 45, yaw };
    threats.sendDrone(me);
    const dx = threats.drone.x - me.x, dz = threats.drone.z - (me.z ?? 0), d = Math.hypot(dx, dz);
    if (old) assert.equal(threats.drone.z, -62);
    else if (Math.acos((dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d) < 1.15) edge++;
    run(30, me, () => blasts.length);
    assert.equal(blasts[0].kind, 'bomb');
    assert.ok(Math.hypot(blasts[0].x - me.x, blasts[0].z - (me.z ?? 0)) < 1.2);
    run(30, me, () => !threats.drone);
    assert.equal(threats.drone, null, 'uzaklaşıp gider');
  }
  assert.ok(edge > 30, `${edge}/50 görüş kenarından`);
});

test('top mermisi oyuncunun derinliğine, istenirse verilen derinliğe düşer', () => {
  const { threats, blasts, run } = field(), me = { x: 3, y: 0, z: 20, yaw: 0 };
  threats.shell(5, { x: 3, y: 0 }); threats.shell(5, me); threats.shell(5, me, null, 28);
  run(4, me);
  assert.deepEqual(blasts.map((b) => b.z), [-0.6, 20, 28]);
});

test('bomba oyuncunun derinliğinde elle alınır, sesi bakışa göre yandan gelir', () => {
  const { threats, pans, run } = field(), me = { x: 0, y: 0, z: 20, yaw: Math.PI / 2 }; // +x'e bakar, sağı +z
  threats.toss(new THREE.Vector3(8, 1.5, 21), 0.5, 21, false);
  run(1.9, me);
  assert.ok(pans[0] > 0.8 && pans[0] < 1.2, `${pans[0]}`);
  assert.ok(threats.reach(me));
  assert.equal(threats.reach({ x: 0, y: 0 }), null);
});

test('oyuncunun bombası düştüğü yerde, arada duvar varsa duvarda patlar', async () => {
  const { createSpace } = await import('./body.js'), noop = () => {}, me = { x: 0, y: 0, z: 0, yaw: 0 };
  const land = (solids) => {
    let blast = null;
    const space = createSpace({ solids, bounds: { x0: -50, x1: 50, z0: -50, z1: 50 } });
    const threats = createThreats({ scene: new THREE.Scene(), space, groundY: () => 0, fx: {}, render: {}, audio: { impact: noop }, onBlast: (pos, kind, own) => { blast = { z: pos.z, kind, own }; } });
    threats.toss(new THREE.Vector3(0, 1.5, 0), 0, -20, true);
    for (let t = 0; t < 4 && !blast; t += 1 / 30) threats.update(1 / 30, t, me);
    return blast;
  };
  const open = land([]), wall = land([{ x: 0, z: -10, hw: 5, hd: 0.15, rot: 0, y0: 0, y1: 11, material: 'concrete' }]);
  assert.ok(open.kind === 'grenade' && open.own && Math.abs(open.z + 20) < 0.5, `${open.z}`);
  assert.ok(wall.z > -9.9 && wall.z < -9, `${wall.z}`);
});

test('dron binanın içinden geçmez, bombası çatıda patlar', async () => {
  const { createSpace } = await import('./body.js');
  const bounds = { x0: -90, x1: 90, z0: -90, z1: 90 }, wall = (x, z, hw, hd, y0, y1) => ({ x, z, hw, hd, rot: 0, y0, y1, material: 'concrete' });
  const solids = [wall(0, -4, 5, 0.15, 0, 11), wall(0, 4, 5, 0.15, 0, 11), wall(-5, 0, 0.15, 4, 0, 11), wall(5, 0, 0.15, 4, 0, 11), wall(0, 0, 5, 4, 2.8, 3)];
  const space = createSpace({ solids, bounds }), noop = () => {}, me = { x: 0.5, y: 0, z: 0.5, yaw: 0 };
  let bombs = 0;
  for (let k = 0; k < 12; k++) {
    const blasts = [], threats = createThreats({ scene: new THREE.Scene(), space, groundY: () => 0, fx: { smoke: noop, tracer: noop }, render: { horizon: noop }, audio: { drone: () => ({ set: noop, stop: noop }), impact: noop, whistle: noop }, onBlast: (pos, kind) => blasts.push({ y: pos.y, kind }) });
    me.yaw = k; threats.sendDrone(me);
    let last = null;
    for (let t = 0; t < 60 && threats.drone; t += 1 / 30) {
      threats.update(1 / 30, t, me);
      const d = threats.drone;
      if (d && last) assert.equal(space.raycast(last, d), null, `${k}: ${JSON.stringify(last)}`);
      last = d && { x: d.x, y: d.y, z: d.z };
    }
    assert.equal(threats.drone, null, 'işi bitince gider');
    for (const b of blasts) { bombs++; assert.ok(b.y >= 2.9, `${b.y}`); }
  }
  assert.ok(bombs >= 10, `${bombs}`);
});

test('dalan dron duranı vurur, son anda yana koşanı ıskalar, tek mermide düşer', () => {
  let still = 0, dodged = 0;
  for (let k = 0; k < 40; k++) {
    const a = field(4), me = { x: 0, y: 0, z: 0, yaw: 0 };
    a.threats.sendDrone(me, 'dive'); a.run(20, me, () => a.blasts.length);
    if (Math.hypot(a.blasts[0].x, a.blasts[0].z) < 1.6) still++;
    const b = field(4), run = { x: 0, y: 0, z: 0, yaw: 0 };
    b.threats.sendDrone(run, 'dive');
    b.run(20, run, () => { const d = b.threats.drones[0]; if (d?.phase === 'dive' && Math.hypot(d.x - run.x, d.z - run.z) < 9) { const l = Math.hypot(d.vx, d.vz); run.x -= d.vz / l * 5.4 / 30; run.z += d.vx / l * 5.4 / 30; } return b.blasts.length; });
    if (Math.hypot(b.blasts[0].x - run.x, b.blasts[0].z - run.z) > 2) dodged++;
  }
  assert.ok(still >= 38, `${still}/40 duran`); assert.ok(dodged >= 25, `${dodged}/40 kaçan`);
  const { threats, run } = field(4), me = { x: 0, y: 0, z: 0, yaw: 0 };
  threats.sendDrone(me, 'dive'); run(1, me); assert.ok(threats.hit(1, threats.drones[0]));
});

test('aynı anda en çok max dron; yerler boşalınca yenisi gelir, düşen oyuncudan uzaklaşırlar', () => {
  const { threats, run } = field(4), me = { x: 0, y: 0, z: 0, yaw: 0, dead: false };
  assert.deepEqual(['dive', 'bomb', 'scout', 'dive', 'dive'].map((k) => threats.sendDrone(me, k)), [true, true, true, true, false]);
  me.dead = true; run(40, me); assert.equal(threats.drones.length, 0);
  assert.ok(threats.sendDrone(me, 'scout')); threats.clear(); assert.equal(threats.drones.length, 0);
});

test('keşif dronu açıktakini bildirir', () => {
  const { threats, spots, blasts, run } = field(4), me = { x: 0, y: 0, z: 0, yaw: 0 };
  threats.sendDrone(me, 'scout'); run(60, me);
  assert.ok(spots.n >= 1 && spots.n <= 4, `${spots.n}`); assert.equal(blasts.length, 0); assert.equal(threats.drones.length, 0);
});

test('çatı altına girince dronlar izini kaybeder: arar, vuramaz, bildiremez, gider', () => {
  for (const kind of ['dive', 'bomb', 'scout']) for (const early of [0, 3, 5]) {
    const { threats, blasts, spots, run } = field(3), me = { x: 0, y: 0, z: 0, yaw: 0 };
    threats.sendDrone(me, kind); run(early, me);
    const before = spots.n; me.x = 9; me.indoor = true; run(40, me);
    assert.equal(threats.drones.length, 0, `${kind} ${early}`); assert.equal(spots.n, before);
    for (const b of blasts) assert.ok(Math.hypot(b.x - me.x, b.z - me.z) > 5, `${kind} ${early}: ${b.x},${b.z}`);
  }
});
