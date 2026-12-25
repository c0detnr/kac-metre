import test from 'node:test';
import assert from 'node:assert/strict';
import { DROP, findLanding, footprint, glide } from './drop.js';

const fly = (o, floor = () => 0, fits = () => true) => {
  const s = { x: 0, y: DROP.high, z: 0, vx: 0, vy: 0, vz: 0, spot: null }; let t = 0;
  while (!glide(s, 1 / 60, { yaw: 0, ...o, floor: floor(s.x, s.z), fits })) if ((t += 1 / 60) > 60) throw new Error('inmedi');
  return { s, t };
};

test('paraşüt hızlı iner; W uzağa, S yakına, Shift çabuk', () => {
  const free = fly({}), fast = fly({ gas: 1 }), slow = fly({ gas: -1 }), dive = fly({ dive: true });
  assert.ok(free.t > 9 && free.t < 15, `${free.t}`); assert.ok(dive.t < free.t * .7, `${dive.t}`);
  assert.ok(fast.s.z < free.s.z && free.s.z < slow.s.z && slow.s.z < 0); // yaw 0: -z
  const { r } = footprint(0, 0, 0); assert.ok(r <= -fast.s.z && r > -fast.s.z * .75, `${r} ${fast.s.z}`); // haritadaki daireye gerçekten yetişilir
});

test('suya ve binaya inmez, inebileceği en yakın yere süzülür', () => {
  const fits = (x, z) => !(Math.abs(x) < 15 && z < -60); // iniş hattı 30 m eninde kapalı
  const { s } = fly({}, undefined, fits);
  assert.ok(s.spot && fits(s.spot.x, s.spot.z)); assert.ok(Math.hypot(s.x - s.spot.x, s.z - s.spot.z) < 1.5, `${s.x},${s.z} ${JSON.stringify(s.spot)}`);
  assert.equal(findLanding(0, 0, () => false, 10), null);
});
