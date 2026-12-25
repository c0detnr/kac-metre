import test from 'node:test';
import assert from 'node:assert/strict';
import { createTempo, spawnPoint } from './tempo.js';

/** mulberry32: tekrarlanabilir sonuç */
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 30;

/** Gelen düşman `travel` sn sonra çatışır, her biri `life` sn yaşar. */
function play(seed, { seconds = 900, travel = 3, life = 9, wounded = false } = {}) {
  const rnd = seeded(seed), tempo = createTempo({ rnd }), foes = [], log = [];
  let allies = 0, quiet = 0, worst = 0, most = 0;
  for (let t = 0; t < seconds; t += DT) {
    for (let i = foes.length - 1; i >= 0; i--) if (t > foes[i].end) foes.splice(i, 1);
    const contact = foes.some((f) => t > f.start), e = tempo.update(DT, { contact, enemies: foes.length, allies, wounded });
    quiet = contact ? 0 : quiet + DT;
    if (contact && log.at(-1)?.type === 'calm') log.push({ type: 'contact', t });
    if (e) {
      log.push({ ...e, t, enemies: foes.length });
      if (e.type === 'ally') allies++;
      else if (e.type !== 'calm') quiet = 0;
      for (let i = 0; i < (e.count ?? 0); i++) foes.push({ start: t + travel, end: t + travel + life * (0.5 + rnd()) });
    }
    worst = Math.max(worst, quiet); most = Math.max(most, foes.length);
  }
  return { log, worst, most, allies };
}

test('çatışmasız ve olaysız boşluk 10 sn\'ye varmaz: sessizlik, yaralı, uzaktan gelen, hiç gelmeyen', () => {
  for (let seed = 1; seed <= 20; seed++) for (const o of [{}, { wounded: true }, { travel: 25 }, { travel: 1e9, life: 1 }, { life: 60 }])
    assert.ok(play(seed, { seconds: 400, ...o }).worst < 10, `${seed} ${JSON.stringify(o)}`);
});

test('sessizlik 4-6 sn sürer, sonra çatışma gelir; dost en çok 4', () => {
  let calm = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { log, allies } = play(seed);
    assert.ok(allies >= 3 && allies <= 4);
    const acts = log.filter((e) => e.type !== 'ally');
    acts.forEach((e, i) => {
      if (e.type !== 'calm' || !acts[i + 1]) return;
      const gap = acts[i + 1].t - e.t;
      assert.ok(gap < 6.2, `${gap}`); // kalan biri sessizliği erken bozabilir
      if (acts[i + 1].type !== 'contact') { calm++; assert.ok(gap > 3.9, `${gap}`); }
    });
  }
  assert.ok(calm > 50);
});

test('dron ve top seyrek ve art arda değil; zamanla sertleşir, 9 düşmanı geçmez', () => {
  let sky = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { log, most } = play(seed, { life: 14 }), acts = log.filter((e) => !['ally', 'calm', 'contact'].includes(e.type));
    acts.forEach((e, i) => { if (e.count) return; sky++; assert.ok(!acts[i + 1] || acts[i + 1].count); });
    const top = (a, b) => Math.max(...log.filter((e) => e.count && e.t >= a && e.t < b).map((e) => e.enemies + e.count));
    assert.ok(top(0, 85) <= 4 && top(600, 900) > 4, `${top(0, 85)} ${top(600, 900)}`);
    assert.ok(most <= 9, `${most}`);
  }
  assert.ok(sky >= 20 && sky < 120, `${sky}`);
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
