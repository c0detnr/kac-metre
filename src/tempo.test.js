import test from 'node:test';
import assert from 'node:assert/strict';
import { createTempo, spawnPoint } from './tempo.js';

/** mulberry32: tekrarlanabilir sonuç */
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 30;

/** Gelen düşman `travel` sn sonra çatışır, her biri `life` sn yaşar; dron `fly` sn havada kalır. */
function play(seed, { seconds = 900, travel = 3, life = 9, fly = 12, down = false, inside = false, open = 0.4 } = {}) {
  const rnd = seeded(seed), tempo = createTempo({ rnd }), foes = [], air = [], log = [];
  let allies = 0, quiet = 0, worst = 0, most = 0, swarm = 0;
  for (let t = 0; t < seconds; t += DT) {
    for (const list of [foes, air]) for (let i = list.length - 1; i >= 0; i--) if (t > list[i].end) list.splice(i, 1);
    const contact = foes.some((f) => t > f.start), e = tempo.update(DT, { contact, enemies: foes.length, allies, drones: air.length, down, inside, open });
    quiet = contact || air.length ? 0 : quiet + DT; // tepede dron varken sessizlik sayılmaz
    if (e) {
      log.push({ ...e, t, enemies: foes.length });
      if (e.type === 'ally') allies++; else quiet = 0;
      if (e.type === 'drone') air.push({ end: t + fly });
      for (let i = 0; i < (e.count ?? 0); i++) foes.push({ start: t + travel, end: t + travel + life * (0.5 + rnd()) });
    }
    worst = Math.max(worst, quiet); most = Math.max(most, foes.length); swarm = Math.max(swarm, air.length);
  }
  return { log, worst, most, swarm, allies };
}

test('çatışmasız ve olaysız boşluk 10 sn\'ye varmaz: uzaktan gelen, hiç gelmeyen, yerde yatan', () => {
  for (let seed = 1; seed <= 20; seed++) for (const o of [{}, { travel: 25 }, { travel: 1e9, life: 1 }, { life: 60 }, { down: true }]) {
    const { worst, allies } = play(seed, { seconds: 400, ...o });
    assert.ok(worst < 10, `${seed} ${JSON.stringify(o)} ${worst}`); assert.equal(allies, 4);
  }
});

test('gök piyadeden bağımsız: üç tür dron ve top, üst üste binmez, sınırı aşmaz, sertleşir', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 10; seed++) {
    const { log, most, swarm } = play(seed, { life: 14 }), sky = log.filter((e) => e.type === 'drone' || e.type === 'shell');
    sky.forEach((e, i) => { kinds.add(e.kind ?? e.type); if (i) assert.ok(e.t - sky[i - 1].t > 2.9); });
    const drones = (a, b) => sky.filter((e) => e.type === 'drone' && e.t >= a && e.t < b).length;
    assert.ok(drones(0, 60) >= 2, `${drones(0, 60)}`); assert.ok(drones(600, 720) > drones(0, 120) * 1.3);
    assert.ok(swarm <= 3 && most <= 14, `${swarm} ${most}`);
  }
  assert.deepEqual([...kinds].sort(), ['bomb', 'dive', 'scout', 'shell']);
});

test('temas kurulmasa da düşman birikip 14\'ü aşmaz', () => {
  for (let seed = 1; seed <= 10; seed++) assert.ok(play(seed, { travel: 1e9, life: 1e9 }).most <= 14);
});

test('yerdeki oyuncuya gökten bir şey gelmez; açık arazide dron, şehirde piyade fazladır', () => {
  const tally = (o) => { let drones = 0, foes = 0; for (let seed = 1; seed <= 8; seed++) for (const e of play(seed, { seconds: 400, life: 30, ...o }).log) { if (e.type === 'drone') drones++; foes += e.count ?? 0; } return { drones, foes }; };
  assert.equal(tally({ down: true }).drones, 0); assert.equal(tally({ inside: true }).drones, 0);
  const field = tally({ open: 1 }), town = tally({ open: 0 });
  assert.ok(field.drones > town.drones && field.foes < town.foes, JSON.stringify({ field, town }));
});

test('spawnPoint görünür yeri, çok yakını ve çok uzağı seçmez; dörtte bir arkadan', () => {
  const rnd = seeded(5), me = { x: 0, z: 0, yaw: 0 }, posts = [];
  for (let x = -80; x <= 80; x += 10) for (let z = -80; z <= 80; z += 10) posts.push({ x, z });
  const clear = (p) => p.x > 0;
  let back = 0;
  for (let i = 0; i < 2000; i++) {
    const p = spawnPoint(posts, me, clear, rnd), d = Math.hypot(p.x, p.z);
    assert.ok(!clear(p) && d >= 28 && d <= 60);
    if (p.z / d > 0.35) back++; // yaw 0: ön -z
  }
  assert.ok(back > 400 && back < 600, `${back}`);
  assert.equal(spawnPoint(posts, me, () => true, rnd), null);
  assert.equal(spawnPoint([{ x: 5, z: 5 }, { x: 90, z: 0 }], me, () => false, rnd), null);
});
