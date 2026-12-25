import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSpace } from './body.js';
import { CoverGrid, TrunkGrid } from './covergrid.js';
import { createNav } from './nav.js';
import { passDistance, trace } from './rules.js';

// Tekrarlanabilir savaş: modüller Math.random'ı yüklenirken alır.
let seedAt = 1;
const reseed = (n) => { seedAt = n; };
Math.random = () => { seedAt = (seedAt + 0x6D2B79F5) | 0; let t = Math.imul(seedAt ^ (seedAt >>> 15), 1 | seedAt); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { createSquad } = await import('./squad.js');

const DT = 1 / 30, flat = () => 0, noop = () => {};
const bounds = { x0: -60, x1: 60, z0: -60, z1: 60 };
const box = (x, z, hw, hd, y1 = 3) => ({ x, z, hw, hd, rot: 0, y0: 0, y1, material: 'concrete' });

// ---- Küçük sahteler: dönüksüz kutular, ızgarada genişlik öncelikli yol ----
function fakeSpace({ solids }) {
  const slab = (a, b, s) => {
    let t0 = 0, t1 = 1, axis = 0;
    for (const [i, o, d, lo, hi] of [[0, a.x, b.x - a.x, s.x - s.hw, s.x + s.hw], [1, a.y, b.y - a.y, s.y0, s.y1], [2, a.z, b.z - a.z, s.z - s.hd, s.z + s.hd]]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return -1; continue; }
      const u = ((d > 0 ? lo : hi) - o) / d, v = ((d > 0 ? hi : lo) - o) / d;
      if (u > t0) { t0 = u; axis = i; } t1 = Math.min(t1, v);
    }
    return t0 <= t1 ? t0 : -1;
  };
  const self = {
    push(p, r) {
      for (let k = 0; k < 3; k++) for (const s of solids) {
        const qx = Math.max(s.x - s.hw, Math.min(s.x + s.hw, p.x)), qz = Math.max(s.z - s.hd, Math.min(s.z + s.hd, p.z));
        const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d > 1e-9) { p.x = qx + dx / d * r; p.z = qz + dz / d * r; continue; }
        const outs = [[s.x - s.hw - r - p.x, 0], [s.x + s.hw + r - p.x, 0], [0, s.z - s.hd - r - p.z], [0, s.z + s.hd + r - p.z]].sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
        p.x += outs[0]; p.z += outs[1];
      }
      p.x = Math.max(bounds.x0 + r, Math.min(bounds.x1 - r, p.x)); p.z = Math.max(bounds.z0 + r, Math.min(bounds.z1 - r, p.z));
    },
    move(p, dx, dz, r) { const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15)); for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; self.push(p, r); } },
    raycast(a, b, { covers = false } = {}) {
      let best = null;
      for (const s of solids) { if (s.cover && !covers) continue; const t = slab(a, b, s); if (t >= 0 && (!best || t < best.t)) best = { solid: s, t, nx: 0, nz: 1 }; }
      return best;
    },
    findCover: () => null, slide: (t) => t,
  };
  return self;
}
function fakeNav({ space }) {
  const free = (x, z) => { const p = { x, z }; space.push(p, 0.35, 0); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
  const W = 119, id = (x, z) => (Math.round(z) + 59) * W + Math.round(x) + 59, X = (i) => i % W - 59, Z = (i) => Math.floor(i / W) - 59;
  let grid = null;
  return {
    free,
    path(a, b, out) {
      grid ??= Array.from({ length: W * W }, (_, i) => free(X(i), Z(i)));
      const start = id(a.x, a.z), goal = id(b.x, b.z), prev = new Int32Array(W * W).fill(-1), queue = [start];
      prev[start] = start;
      for (let k = 0; k < queue.length && prev[goal] < 0; k++) for (const d of [1, -1, W, -W]) { const n = queue[k] + d; if (n >= 0 && n < W * W && prev[n] < 0 && (grid[n] || n === goal)) { prev[n] = queue[k]; queue.push(n); } }
      if (prev[goal] < 0) return null;
      for (let i = goal; i !== start; i = prev[i]) out.unshift({ x: X(i), z: Z(i) });
      return out;
    },
    refresh: noop,
  };
}
function fakeCovers(spots) {
  const list = spots.map((s) => (s.cover = { ...s, hp: 1 }));
  return {
    list, integrity: (c) => c.hp, wear(c) { c.hp -= 0.012; },
    raycast(a, b) {
      let best = null;
      for (const c of list) {
        if (c.hp <= 0.05) continue;
        const nx = Math.sin(c.rot), nz = Math.cos(c.rot), da = (a.x - c.x) * nx + (a.z - c.z) * nz, db = (b.x - c.x) * nx + (b.z - c.z) * nz;
        if (da * db >= 0) continue;
        const t = da / (da - db), along = (a.x + (b.x - a.x) * t - c.x) * nz - (a.z + (b.z - a.z) * t - c.z) * nx;
        if (Math.abs(along) < c.w / 2 && a.y + (b.y - a.y) * t < c.h * c.hp && (!best || t < best.t)) best = { cover: c, t };
      }
      return best;
    },
  };
}
function fakeSoldier() {
  const group = new THREE.Group(), target = new THREE.Vector3();
  const tall = () => ({ prone: 0.4, crawl: 0.4, crouch: 1.1, blind: 1.1 })[self.state] ?? 1.75;
  const self = {
    group, state: 'crouch', onBleed: null, face: 0,
    setState(s) { if (self.state !== 'dead') self.state = s; }, setFacing(a) { self.face = a; }, aimAt(p) { target.copy(p); },
    muzzle(out) { out.set(target.x - group.position.x, 0, target.z - group.position.z).setLength(0.6).add(group.position); out.y += tall() * 0.8; return out; },
    ejector: (out) => out.copy(group.position), kick: noop, reload: noop, flinch: noop, throwGrenade: noop, sever: () => true, update: noop, dispose() { self.disposed = true; },
    die() { self.state = 'dead'; },
    hitTest(a, b) {
      const p = group.position, h = tall(), d = b.clone().sub(a), l = d.x * d.x + d.z * d.z || 1, t = ((p.x - a.x) * d.x + (p.z - a.z) * d.z) / l, y = a.y + d.y * t - p.y;
      if (t < 0 || t > 1 || y < 0 || y > h || Math.hypot(a.x + d.x * t - p.x, a.z + d.z * t - p.z) > 0.22) return null;
      return { t, part: y > h - 0.22 ? 'head' : y > h * 0.5 ? 'torso' : 'legL' };
    },
  };
  return self;
}

/** Küçük savaş alanı; roam.js'teki squadShot'ın sadesi. */
function arena({ solids = [], spots = [], me = {}, make = {}, seed = 1 } = {}) {
  reseed(seed);
  const space = (make.space ?? fakeSpace)({ solids, bounds }), covers = (make.covers ?? fakeCovers)(spots, solids, space);
  const nav = (make.nav ?? fakeNav)({ space, bounds }), scene = new THREE.Scene(), body = fakeSoldier();
  const player = { x: 0, y: 0, z: 0, yaw: 0, state: 'aim', dead: false, suppress: 0, hitTest: body.hitTest, ...me }, log = { shots: [], hits: 0, kills: 0, nades: 0 };
  const squad = createSquad({
    scene, space, nav, covers, groundY: flat, spots, createSoldier: make.soldier ?? fakeSoldier,
    fx: { muzzle: noop, casing: noop, drip: noop }, render: { flash: noop }, sound: { shot: noop, scream: noop, bodyfall: noop, headshot: noop },
    toss() { log.nades++; return true; },
    onShot(e, a, b) {
      const foes = squad.list.filter((o) => o.side !== e.side).map((o) => o.target);
      if (e.side === 'enemy' && !player.dead) foes.push(player);
      const start = a.clone(), hit = trace(a, b, { covers, targets: foes, groundY: flat }), wall = space.raycast(a, b);
      log.shots.push({ e, foe: e.foe, from: start, to: b.clone(), eye: { x: e.x, y: 1.4, z: e.z }, wall: wall?.t ?? 2, t: hit?.t ?? 2 });
      if (hit?.kind === 'cover' && (!wall || hit.t < wall.t)) covers.wear(hit.cover, b.lerpVectors(a, b, hit.t));
      for (const o of squad.list) if (o.side !== e.side && passDistance(a, b, o.x, 1.1, o.z) < 1.25) squad.suppress(o, 0.15);
      if (hit?.kind !== 'target' || (wall && wall.t < hit.t)) return false;
      if (hit.target === player) { log.hits++; return true; }
      if (squad.hit(hit.target.e, hit.part, new THREE.Vector3(1, 0.5, 0), 0.6) === 'kill') log.kills++;
      return true;
    },
  });
  const run = (seconds, each) => {
    for (let t = 0; t < seconds; t += DT) {
      body.state = player.state; body.group.position.set(player.x, 0, player.z);
      squad.update(DT, player); each?.(t);
    }
  };
  return { squad, space, nav, covers, player, log, run };
}
/** Koordinatlar hep aynı: karışık açılı siperler ve birkaç duvar */
function field() {
  const spots = [], solids = [box(-9, -14, 4, 0.3), box(14, -6, 0.3, 5), box(-16, 8, 3, 3), box(8, 17, 5, 0.3), box(22, -22, 4, 2), box(-24, -20, 2, 4)];
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, r = 7 + i * 0.9;
    const s = { x: Math.sin(a) * r, z: Math.cos(a) * r, rot: a + (i % 3 - 1) * 0.4, w: i % 7 ? 2 : 0.5, h: i % 7 ? 1.2 : 6, material: i % 7 ? 'sandbag' : 'trunk', cover: null };
    if (solids.every((b) => Math.abs(b.x - s.x) > b.hw + 1.6 || Math.abs(b.z - s.z) > b.hd + 1.6)) spots.push(s);
  }
  return { spots, solids };
}
const inside = (solids, e) => solids.some((s) => Math.abs(e.x - s.x) < s.hw + 0.2 && Math.abs(e.z - s.z) < s.hd + 0.2);
const firing = (e) => ['ready', 'burst', 'gap'].includes(e.phase);
const face = (g, f) => ((f.x - g.x) * g.nx + (f.z - g.z) * g.nz) / Math.hypot(f.x - g.x, f.z - g.z);

test('duvarın ardındaki oyuncuya ateş edilmez, düşman çevresinden dolaşıp görür', () => {
  const solids = [box(0, -8, 14, 0.3)], a = arena({ solids, me: { state: 'crouch' } });
  a.squad.spawn('enemy', 0, -30); a.squad.spawn('enemy', 6, -32);
  a.run(40);
  assert.ok(a.log.shots.length > 10, `${a.log.shots.length} atış`);
  for (const s of a.log.shots) assert.equal(a.space.raycast(s.eye, { x: 0, y: 0.7, z: 0 }), null);
});

test('oyuncu bütünüyle kapalıysa hiç mermi çıkmaz', () => {
  const a = arena({ solids: [box(0, -3, 3, 0.3), box(0, 3, 3, 0.3), box(-3, 0, 0.3, 3), box(3, 0, 0.3, 3)] });
  for (let i = 0; i < 4; i++) a.squad.spawn('enemy', i * 6 - 9, -25);
  a.run(30);
  assert.equal(a.log.shots.length, 0);
});

test('siper hedefe göre korunaklı yandan, 8-28 m içinde ve ayaktayken seçilir', () => {
  const { spots, solids } = field();
  let holds = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const a = arena({ spots, solids, seed, me: { x: seed - 3, z: 2 } });
    spots.forEach((s, i) => { if (i % 5 === 0) s.cover.hp = 0.1; });
    for (let i = 0; i < 4; i++) a.squad.spawn('enemy', i * 5 - 9, -34);
    const was = new Map();
    a.run(10, () => {
      for (const e of a.squad.list) {
        if (e.phase !== 'move' || e.hold.open || was.get(e) === e.hold.cx) continue;
        was.set(e, e.hold.cx); holds++;
        const h = e.hold, behind = (h.x - h.cx) * h.nx + (h.z - h.cz) * h.nz;
        assert.ok(behind < -0.6 && h.cover.hp >= 0.3);
        assert.ok(face(h, { x: e.lx, z: e.lz }) > 0.5, `${face(h, { x: e.lx, z: e.lz })}`);
      }
    });
  }
  assert.ok(holds > 20, `${holds}`);
});

test('siperin arkasındakine baskı ateşi sürer ve siper erir', () => {
  const cover = { x: 0, z: -0.9, rot: 0, w: 2, h: 1.2, material: 'sandbag', cover: null };
  const a = arena({ spots: [cover] });
  a.squad.spawn('enemy', 0, -20);
  a.run(6); a.player.state = 'crouch'; a.log.shots.length = 0;
  a.run(25);
  assert.ok(a.log.shots.length > 25 && cover.cover.hp < 0.9, `${a.log.shots.length} ${cover.cover.hp}`);
});

test('aynı anda en çok 4 düşman oyuncuya ateş eder, çevresine yayılırlar', () => {
  const { spots, solids } = field();
  let most = 0, wide = 0, back = 0, open = 0, longest = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const a = arena({ spots, solids, seed }), first = new Set();
    for (let i = 0; i < 9; i++) a.squad.spawn('enemy', Math.sin(i) * 34, -Math.cos(i * 0.5) * 34);
    a.run(45, () => {
      const on = a.squad.list.filter((e) => firing(e) && e.foe === a.player);
      most = Math.max(most, on.length);
      open = on.length < 2 ? open + DT : 0; longest = Math.max(longest, open);
      let left = 0, right = 0;
      for (const e of a.squad.list) if (Math.hypot(e.x, e.z) < 30) { if (e.x < -7) left++; if (e.x > 7) right++; }
      wide += left > 0 && right > 0;
    });
    for (const s of a.log.shots) {
      if (first.has(s.e)) continue;
      first.add(s.e);
      if (s.e.z > 0 && s.foe === a.player) { back++; assert.equal(a.player.hitTest(s.from, s.to), null); }
    }
    assert.ok(a.log.hits > 0, 'tehdit: oyuncu vurulabiliyor');
  }
  assert.equal(most, 4); assert.ok(longest >= 2, 'baskının arası: siperden çıkma fırsatı'); assert.ok(back >= 3, `${back}`); assert.ok(wide > 5 * 45 * 30 * 0.4, `${wide}`);
});

test('arkadan gelen ilk seri oyuncuyu vurmaz, dönüp bakana kadar vakti olur', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const a = arena({ seed, me: { yaw: Math.PI } }); // +z'ye bakıyor, düşman -z'de
    a.squad.spawn('enemy', 0, -9);
    a.run(8);
    assert.ok(a.log.shots.length >= 3);
    for (const s of a.log.shots.slice(0, 3)) assert.equal(a.player.hitTest(s.from, s.to), null);
  }
});

test('ölen listeden çıkar ve hedef olmaz; ceset görünürken kalkmaz, sonra 8\'e iner', () => {
  const a = arena({ me: { yaw: 0 } }), gone = [];
  for (let i = 0; i < 18; i++) gone.push(a.squad.spawn(i % 2 ? 'enemy' : 'ally', i * 1.5 - 11, -14));
  assert.equal(a.squad.spawn('enemy', 0, 20), null, '18 asker sınırı');
  assert.equal(a.squad.count('enemy'), 9);
  a.run(DT);
  for (const e of gone.slice(0, 11)) a.squad.kill(e, null);
  a.run(1);
  assert.ok(gone.slice(0, 11).every((e) => e.dead && !a.squad.list.includes(e)) && a.squad.list.every((e) => !gone.slice(0, 11).includes(e.foe)));
  const n = a.squad.dead.length; assert.ok(n >= 11);
  a.player.yaw = Math.PI; a.run(1);
  assert.ok(a.squad.dead.length < n && a.squad.dead.length >= 8);
});

test('patlama duvarın ardını öldürmez; yakındaki siperliye bomba atılır', () => {
  const a = arena({ solids: [box(0, -10, 5, 0.3)], me: { z: 30 } });
  const near = a.squad.spawn('enemy', 0, -9), behind = a.squad.spawn('enemy', 0, -11);
  assert.equal(a.squad.blast(new THREE.Vector3(0.5, 0, -9), 2), 1);
  assert.ok(near.dead && !behind.dead);
  const cover = { x: 0, z: -0.9, rot: 0, w: 2, h: 1.2, material: 'sandbag', cover: null }, b = arena({ spots: [cover] });
  b.squad.spawn('enemy', 0, -11); b.run(2); b.player.state = 'crouch'; b.run(25);
  assert.ok(b.log.nades >= 1 && b.log.nades <= 3, `${b.log.nades}`);
});

test('dost oyuncuyla gelir: 8-20 m çevresinde kalır, nişan hattında durmaz', () => {
  const { spots, solids } = field(), a = arena({ spots, solids, me: { x: 0, z: 25, state: 'walk' } });
  for (let i = 0; i < 3; i++) a.squad.spawn('ally', i * 3 - 3, 32);
  let near = 0, n = 0, line = 0;
  a.run(60, (t) => {
    if (a.player.z > -15) a.player.z -= DT * 2; else a.player.state = 'aim';
    if (t < 8) return;
    for (const e of a.squad.list) { n++; near += Math.hypot(e.x - a.player.x, e.z - a.player.z) < 24; if (t > 45) line += Math.abs(e.x - a.player.x) < 1 && e.z < a.player.z; }
  });
  assert.ok(near / n > 0.85, `${near / n}`); assert.ok(line < 15 * 30 * 3 * 0.1, `${line}`);
});

/** 60 sn, iki taraf, ölenin yerine yenisi. */
function battle(make, seed) {
  const { spots, solids } = field(), a = arena({ spots, solids, seed, make, me: { state: 'crouch' } });
  let stuck = 0, spent = 0, frames = 0;
  a.run(60, (t) => {
    if (a.squad.list.length < 12) a.squad.spawn(a.squad.count('ally') < 4 ? 'ally' : 'enemy', (seedAt % 40) - 5, a.squad.count('ally') < 4 ? 12 : -38);
    a.player.state = t % 6 < 3 ? 'aim' : 'crouch';
    for (const e of a.squad.list) { assert.ok(Number.isFinite(e.x + e.z)); stuck += inside(solids, e); }
    frames++;
  });
  for (const side of ['enemy', 'ally']) assert.ok(a.log.shots.filter((s) => s.e.side === side).length > 60, side);
  assert.equal(stuck, 0); assert.ok(a.log.kills >= 3, `${a.log.kills}`);
  return a;
}
test('60 sn savaş: iki taraf da atar, ölür, kimse duvarın içinde kalmaz', () => { for (let seed = 1; seed <= 4; seed++) battle({}, seed); });

// ---- Gerçek modüllerle: çarpışma, yol, eriyen hücreler, asker ----
function realCovers(spots, solids, space) {
  for (const s of spots) {
    const o = { x: s.x, y: 0, z: s.z, w: s.w, h: s.h, material: s.material, rot: s.rot };
    s.cover = { ...o, grid: s.material === 'trunk' ? new TrunkGrid(o) : new CoverGrid(o) };
    space.add({ x: s.x, z: s.z, hw: s.w / 2, hd: s.material === 'trunk' ? s.w / 2 : s.cover.grid.depth / 2, rot: s.rot, y0: 0, y1: s.h, material: s.material, cover: s.cover, thin: s.material === 'trunk' });
  }
  const list = spots.map((s) => s.cover);
  return {
    list, integrity: (c) => c.grid.integrity(),
    wear(c, p) { const dx = p.x - c.x, dz = p.z - c.z; c.grid.damage(c.x + (c.material === 'trunk' ? dx : dx * Math.cos(c.rot) - dz * Math.sin(c.rot)), p.y, 0.1, 0.6); },
    raycast(a, b) { let best = null; for (const cover of list) { const t = cover.grid.raycast(a, b); if (t >= 0 && (!best || t < best.t)) best = { cover, t }; } return best; },
  };
}
test('gerçek body, nav ve covergrid ile 60 sn savaş', () => { for (let seed = 1; seed <= 3; seed++) battle({ space: createSpace, nav: createNav, covers: realCovers }, seed); });

test('yerdeki oyuncuyu dost sarar: vurulanın yerine başkası gelir, kimse yoksa ya da yol kapalıysa yine kurtulur', () => {
  /** Kurtarma kaç saniye sürdü; each: her karede araya giren olay. */
  const save = (a, left, each) => {
    a.player.dead = true; a.squad.rescue(left);
    let took = null;
    a.run(left + 10, (t) => { if (took === null) { if (!a.squad.aiding) took = t; else each?.(t); } });
    assert.ok(took !== null, 'kurtarma bitti');
    return took;
  };
  let a = arena({ me: { x: 0, z: 0 } });
  const e = a.squad.spawn('ally', 12, 6), t = save(a, 15);
  assert.ok(t >= 3 && t < 10, `${t}`); assert.ok(!e.dead && e.phase !== 'aid');

  a = arena({ me: { x: 0, z: 0 } }); // ilk gelen yarı yolda ölür
  const first = a.squad.spawn('ally', 9, 0); a.squad.spawn('ally', -20, 0);
  assert.ok(save(a, 15, (s) => { if (s > 1 && !first.dead) a.squad.kill(first, null); }) < 15);

  a = arena({ me: { x: 0, z: 0 } }); // hiç dost yok, düşman dolu
  for (let i = 0; i < 18; i++) a.squad.spawn('enemy', i * 3 - 24, -40);
  assert.ok(save(a, 8) < 12);

  const walls = [box(0, -3, 3.3, 0.3), box(0, 3, 3.3, 0.3), box(-3, 0, 0.3, 3.3), box(3, 0, 0.3, 3.3)];
  a = arena({ me: { x: 0, z: 0 }, solids: walls }); a.squad.spawn('ally', 12, 6); // yol kapalı
  assert.ok(save(a, 8) < 12);
});

test('karanlıkta uzaktan görülmez, fener görüş mesafesini aşar', () => {
  const shots = (me, z) => { const a = arena({ me }); a.squad.setSight(26); const e = a.squad.spawn('enemy', 0, z); let seen = false; a.run(0.6, () => { seen ||= e.see === 2; }); return seen; };
  assert.equal(shots({}, -20), true); assert.equal(shots({ dark: true }, -20), false); assert.equal(shots({ dark: true }, -9), true);
  assert.equal(shots({}, -34), false); assert.equal(shots({ lit: true }, -34), true);
});

test('oyuncunun dronu: düşman ateş eder, kimi kaçar, bomba atmaz; uçuş bitince unutur', () => {
  let shots = 0, ran = 0, froze = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { spots, solids } = field(), a = arena({ spots, solids, seed, me: { x: 45, z: 45, state: 'crouch' } });
    const es = [0, 1, 2].map((i) => a.squad.spawn('enemy', i * 5 - 5, -10));
    a.run(1);
    const air = { x: 0, y: 3, z: 6, speed: 13, state: 'air', dead: false };
    a.player.air = air; a.log.nades = 0;
    a.run(5, (t) => {
      air.z = 6 - t * 2.4;
      for (const e of es) { if (e.fear === air && e.phase === 'move') ran++; if (e.s.state === 'walk' && e.phase === 'hide') froze++; }
    });
    shots += a.log.shots.filter((s) => s.foe === air).length;
    assert.equal(a.log.nades, 0);
    air.dead = true; a.player.air = null;
    a.run(1);
    for (const e of es) assert.notEqual(e.foe, air);
  }
  assert.ok(shots > 40 && ran > 0 && froze > 0, `${shots} ${ran} ${froze}`);
});
