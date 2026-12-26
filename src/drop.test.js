import test from 'node:test';
import assert from 'node:assert/strict';
import { DROP, findLanding, footprint, forecast, guide } from './drop.js';
import { AIR, createRig } from './rig.js';

const DT = 1 / 60, still = { yaw: 0, side: 0, gas: 0, dive: false, brake: false };
/** 215 m'den atlar; plan(high): o yükseklikteki girdi. */
function jump(plan = () => ({}), fits = null) {
  const r = createRig(), log = []; r.start({ x: 0, y: DROP.high, z: 0, vx: 0, vy: 4, vz: -34, yaw: 0 });
  let t = 0, opened = 0, near = 0, peak = 0;
  while (r.y > 0) {
    if (!r.open && r.y < DROP.auto) { r.deploy(); opened = t; }
    const i = { ...still, ...plan(r.y) }; if (fits && r.open && r.y < DROP.assist) i.goal = guide(r, r.y, i, fits);
    r.update(DT, i); t += DT; if (t > 90) throw new Error('inmedi');
    if (r.open) { peak = Math.max(peak, r.load); near = Math.atan2(Math.hypot(r.x - r.cx, r.z - r.cz), r.cy - r.y); log.push({ t: t - opened, swing: near, v: -r.vy, y: r.y, rope: Math.hypot(r.x - r.cx, r.y - r.cy, r.z - r.cz), turn: r.turn }); }
  }
  return { r, t, log, peak };
}

test('açılış: sert ama taşınır darbe, sonra sabit iniş; ip uzamaz', () => {
  const { log, peak, t } = jump(), end = log.at(-1);
  assert.ok(peak > 2.5 && peak < 9, `${peak} g`); assert.ok(Math.abs(end.v - AIR.sink) < .8, `${end.v}`);
  assert.ok(log.every((l) => l.rope < AIR.rope + .05)); assert.ok(t > 14 && t < 28, `${t}`);
  const full = log.find((l) => l.v < 9); assert.ok(full.y > 50, `${full.y}`); // paraşüt yerden çok önce tutar
});

test('beden sarkaçtır: açılışta savrulur, zamanla durulur, sert dönüşte dışa açılır', () => {
  const { log } = jump(), swing = (a, b) => Math.max(...log.filter((l) => l.t > a && l.t < b).map((l) => l.swing));
  assert.ok(swing(1, 4) > .12, `${swing(1, 4)}`); assert.ok(swing(10, 13) < swing(1, 4) * .6, `${swing(10, 13)}`);
  const spiral = jump((y) => ({ yaw: y < 60 ? (60 - y) * .25 : 0 })).log.filter((l) => l.y < 40 && l.y > 5);
  assert.ok(Math.max(...spiral.map((l) => l.swing)) > .1); assert.ok(spiral.every((l) => l.swing < 1.2));
});

test('fren son metrelerde yumuşatır, erken basılırsa tükenir', () => {
  const none = jump().log.at(-1).v, good = jump((y) => ({ brake: y < 8 })).log.at(-1).v, early = jump((y) => ({ brake: y < 60 })).log.at(-1).v;
  assert.ok(good < DROP.soft && none > DROP.soft, `${good} ${none}`); assert.ok(early > good + .8, `${early}`);
});

test('haritadaki daireye yetişilir, tahmin iniş yerini tutar', () => {
  const c = footprint(0, 0, 0), far = jump(() => ({ gas: 1 })).r, near = jump(() => ({ gas: 1, yaw: Math.PI })).r;
  assert.ok(-far.z >= -c.z + c.r * .8, `${far.z} ${c.z} ${c.r}`); assert.ok(near.z >= c.z + c.r * .8, `${near.z}`);
  let guess; const { r } = jump((y) => { if (y < 60 && !guess) guess = true; return {}; });
  const again = createRig(); again.start({ x: 0, y: DROP.high, z: 0, vx: 0, vy: 4, vz: -34, yaw: 0 });
  while (again.y > 50) { if (again.y < DROP.auto) again.deploy(); again.update(DT, still); }
  const f = forecast(again, again.y, still); assert.ok(Math.hypot(f.x - r.x, f.z - r.z) < 12, `${f.z} ${r.z}`);
});

test('suya ve binaya inmez, inebileceği en yakın yere süzülür', () => {
  const plain = jump().r, fits = (x, z) => Math.hypot(x - plain.x, z - plain.z) > 12;
  const { r } = jump(undefined, fits);
  assert.ok(fits(r.spot.x, r.spot.z)); assert.ok(Math.hypot(r.x - r.spot.x, r.z - r.spot.z) < 2.5, `${r.x},${r.z} ${JSON.stringify(r.spot)}`);
  assert.equal(findLanding(0, 0, () => false, 10), null);
});
