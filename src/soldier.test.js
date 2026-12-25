import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createSoldier } from './soldier.js';

const DT = 1 / 60;

/** Yerdeki ayağın dünya hızı (m/s): yüzde 95'i ve ortalaması. move(t) → [vx, vz, yüz]. */
function slip(state, move, { seconds = 5, seed = 5, side = 0, aim } = {}) {
  const s = createSoldier({ seed }), p = s.group.position, last = [null, null], v = [];
  s.setLean(side); s.setState(state); if (aim) s.aimAt(aim);
  const contact = (k, pitchDown) => { // basan burun ya da topuk, dünya
    const an = s.joints[12 + k], toe = s.joints[14 + k], u = new Vector3().subVectors(toe, an).normalize();
    const w = new Vector3().crossVectors(new Vector3(-u.z, 0, u.x).normalize(), u);
    return s.group.children[0].localToWorld(u.multiplyScalar(pitchDown ? 0.185 : -0.08).addScaledVector(w, -0.09).add(an).clone());
  };
  for (let t = 0; t < seconds; t += DT) {
    const [vx, vz, face] = move(t);
    p.x += vx * DT; p.z += vz * DT; if (face !== undefined) s.setFacing(face);
    s.update(DT); s.group.updateMatrixWorld(true);
    for (const k of [0, 1]) {
      const down = s.joints[14 + k].y < s.joints[12 + k].y - 0.001, now = [contact(k, true), contact(k, false)], c = now[down ? 0 : 1], was = last[k]?.[down ? 0 : 1];
      if (t > 1 && was && c.y < 0.008 && was.y < 0.008) v.push(Math.hypot(c.x - was.x, c.z - was.z) / DT);
      last[k] = now;
    }
  }
  assert.ok(s.joints.every((q) => Number.isFinite(q.x + q.y + q.z)));
  s.dispose(); v.sort((a, b) => a - b);
  return { n: v.length, p95: v[Math.floor(v.length * 0.95)] ?? 0, mean: v.reduce((a, b) => a + b, 0) / (v.length || 1) };
}

const go = (speed, angle, face = Math.PI / 2) => () => [Math.cos(angle) * speed, -Math.sin(angle) * speed, face];
const far = new Vector3(0, 1.3, -400), N = Math.PI / 2;
const cases = {
  'yürüyüş 1.5': ['walk', go(1.5, N)], 'yürüyüş 2.1': ['walk', go(2.1, N)], 'yürüyüş 3': ['walk', go(3, N)], 'koşu 3.9': ['run', go(3.9, N)], 'koşu 5.4': ['run', go(5.4, N)],
  'koşu zikzak': ['run', (t) => { const a = Math.floor(t / 1.2) % 2 ? N + 1.57 : N; return [Math.cos(a) * 5.2, -Math.sin(a) * 5.2, a]; }],
  'nişan ileri': ['aim', go(2, N), { aim: far }], 'nişan geri': ['aim', go(2, -N), { aim: far }], 'nişan sağ': ['aim', go(2, 0), { aim: far }], 'nişan sol': ['aim', go(2, Math.PI), { aim: far }],
  'nişan sağ geri': ['aim', go(2, -N / 2), { aim: far }], 'nişan sol ileri': ['aim', go(2, N * 1.5), { aim: far }],
  'çömelik 1.6': ['crouch', go(1.6, N)], 'dur kalk': ['walk', (t) => [0, t % 2 < 1 ? -2.1 : 0, N]], 'yerinde dönüş': ['walk', (t) => [0, 0, t * 1.5]],
};
test('basan ayak kaymaz', () => {
  for (const [name, args] of Object.entries(cases)) {
    const r = slip(...args);
    if (process.env.SLIP) console.log(name.padEnd(18), r.n, r.mean.toFixed(3), r.p95.toFixed(3));
    assert.ok(r.n > 20 && r.mean < (name === 'koşu zikzak' ? 0.8 : 0.25), `${name}: ${JSON.stringify(r)}`);
  }
});

test('koşu: tempo insan sınırında, itiş bacağı kalçanın arkasına uzanır, eller silahta kalır', () => {
  for (const speed of [3.9, 5.4]) {
    const s = createSoldier({ seed: 5 }), J = s.joints; s.setState('run'); s.setFacing(0, true);
    let from = 0, back = 0, knee = 0, near = 9, far = 0;
    for (let t = 0; t < 7; t += DT) {
      s.group.position.x += speed * DT; s.update(DT);
      if (t < 2) { from = s.steps; continue; }
      back = Math.min(back, J[12].x - J[1].x);
      knee = Math.max(knee, Math.PI - J[1].clone().sub(J[10]).angleTo(J[12].clone().sub(J[10])));
      const grip = J[8].distanceTo(J[21]); near = Math.min(near, grip); far = Math.max(far, grip);
    }
    const cadence = (s.steps - from) * 12;
    assert.ok(cadence >= 155 && cadence <= 200, `${speed} m/sn: dakikada ${cadence} adım`);
    assert.ok(back < -0.3 && knee < 2.2, `${speed} m/sn: ${back} m geri, diz ${knee}`);
    assert.ok(far - near < 0.005, `sol el silahta ${far - near} m kaydı`);
    s.dispose();
  }
});

test('yaslanma ve yandan kör ateş iki uçta da çalışır', () => {
  for (const side of [-1, 1]) {
    const s = createSoldier({ seed: 3 }), aim = new Vector3(0, 1.3, -20), a = new Vector3(), b = new Vector3();
    const tick = (n) => { for (let i = 0; i < n; i++) s.update(DT); s.group.updateMatrixWorld(true); };
    const at = (i) => s.group.children[0].localToWorld(s.joints[i].clone());
    s.setFacing(Math.PI / 2, true); s.setLean(side); s.setState('lean'); s.aimAt(aim); tick(120);
    assert.ok(s.muzzle(a).y > 1.6, 'silah dik');
    assert.ok(Math.sign(at(14).x - at(12).x) === side, 'yüz uca dönük');
    const head = at(5);
    assert.equal(s.hitTest(b.copy(head).setZ(4), a.copy(head).setZ(-4)).part, 'head');
    assert.equal(s.droneOut(), false, 'dron ayakta çıkmaz');
    s.setState('blind'); tick(120);
    assert.ok(s.muzzle(a).x * side > 0.35 && a.z < -0.45, 'namlu köşeden dışarıda');
    assert.ok(at(5).x * side < 0.2, 'baş siperde');
    s.setLean(0); tick(120);
    assert.ok(at(5).y < 1.2, 'uç verilmeyince eski çömelik kör ateş');
    s.setLean(side); s.setState('lean'); tick(120); s.setState('aim'); tick(27);
    s.muzzle(a);
    assert.ok(a.clone().sub(at(20)).angleTo(aim.clone().sub(a)) < 0.06, 'nişana yarım saniyede geçer');
    for (const st of ['walk', 'lean']) for (const act of ['reload', 'tourniquet', 'swapWeapons', 'clearJam', 'throwGrenade', 'kick', 'ejector']) {
      s.setBack('sniper'); s.setState(st); act === 'ejector' ? s.ejector(a) : s[act](act === 'kick' ? undefined : 0.5); s.flinch(new Vector3(1, 0, 1)); s.protect(0.2); tick(45);
      assert.ok(s.joints.every((p) => Number.isFinite(p.x + p.y + p.z)), `${st} ${act}`);
    }
    s.dispose();
  }
});
