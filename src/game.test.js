import test from 'node:test';
import assert from 'node:assert/strict';
import { CoverGrid } from './covergrid.js';
import { createGestures } from './input.js';
import { CAMP, ENEMY, OPENING, QUIET, SCRIPT, SOLDIERS, aimError, blastHits, createDirector, createRoster, metres, parseCorpse, trace, wound } from './rules.js';

const flat = () => 0;

// Tek ızgarayı covers.js arayüzüyle sarar
function wall(material = 'wood') {
  const grid = new CoverGrid({ x: 0, y: 0, w: 1.2, h: 1.2, material, random: () => 0.5 });
  return { grid, raycast(a, b) { const t = grid.raycast(a.x, a.y, b.x, b.y); return t < 0 ? null : { t, cover: this }; } };
}
const man = (x, y0, y1) => ({ hitTest(a, b) { const t = (x - a.x) / (b.x - a.x), y = a.y + (b.y - a.y) * t; return t >= 0 && t <= 1 && y > y0 && y < y1 ? { part: 'torso', t } : null; } });

test('çömelen asker sağlam siperde vurulmaz, delik açılınca aynı mermiyle vurulur', () => {
  const covers = wall(), target = man(-1.4, 0.2, 1.1), env = { covers, targets: [target], groundY: flat };
  const from = { x: 10, y: 0.7 }, to = { x: -50, y: 0.7 };
  assert.equal(trace(from, to, env).kind, 'cover');
  let shots = 0;
  for (; shots < 80 && trace(from, to, env).kind === 'cover'; shots++) {
    const t = trace(from, to, env).t;
    covers.grid.damage(from.x + (to.x - from.x) * t, 0.7, 0.1, 1);
  }
  assert.ok(shots > 3 && shots < 80, `${shots} mermi`);
  assert.equal(trace(from, to, env).kind, 'target');
  // Sağlam kalan yükseklikten geçen mermi hâlâ durur
  assert.equal(trace({ x: 10, y: 0.2 }, { x: -50, y: 0.2 }, env).kind, 'cover');
});

test('siperin üstünden geçen mermi ayaktakini vurur, çömeleni vurmaz', () => {
  const covers = wall(), from = { x: 10, y: 1.4 }, to = { x: -50, y: 1.4 };
  assert.equal(trace(from, to, { covers, targets: [man(-1.4, 0, 1.7)], groundY: flat }).kind, 'target');
  assert.equal(trace(from, to, { covers, targets: [man(-1.4, 0, 1.15)], groundY: flat }), null);
});

test('yere giden mermi zeminde durur, arkasındakini vurmaz', () => {
  const hit = trace({ x: 0, y: 1 }, { x: 40, y: -3 }, { covers: { raycast: () => null }, targets: [man(20, -5, 5)], groundY: flat });
  assert.equal(hit.kind, 'ground');
  assert.ok(Math.abs(hit.t - 0.25) < 0.01);
});

test('düşman yeni gördüğüne ıskalar, sapma her atışta daralır', () => {
  let err = aimError(0, { fresh: true, distance: 11, rnd: () => 0 });
  assert.ok(err > 0.75, 'ilk mermi ayaktaki adamın (yarı boy ~0.6 m) dışından geçer');
  const first = err;
  for (let i = 0; i < 6; i++) err = aimError(err, { fresh: false });
  assert.ok(Math.abs(err) < 0.4 * first);
  assert.ok(ENEMY.ready >= 0.8, 'hazırlık okunur');
});

test('yaralanma: kafa öldürür, gövde iki, uzuv kopması tekrar ister', () => {
  const body = () => ({ hp: 1, limbs: {} });
  assert.equal(wound(body(), 'head', () => 0).state, 'dead');
  const b = body();
  assert.equal(wound(b, 'torso', () => 0.9).state, 'alive');
  assert.equal(wound(b, 'torso', () => 0.9).state, 'dead');
  const c = body();
  assert.deepEqual(wound(c, 'legL', () => 0), { state: 'alive', sever: false });
  assert.deepEqual(wound(c, 'legL', () => 0), { state: 'crawl', sever: true });
});

test('patlama uzaklıkla azalır, yatmak ve siper korur', () => {
  assert.equal(blastHits(0.5, 2, { prone: true, shielded: true }), 3);
  assert.equal(blastHits(3, 2), 2);
  assert.equal(blastHits(3, 2, { prone: true }), 1);
  assert.equal(blastHits(3, 2, { prone: true, shielded: true }), 0);
  assert.equal(blastHits(9, 2), 0);
});

function run(director, seconds, now, dt = 0.05) {
  const out = [];
  for (let t = 0; t < seconds; t += dt) { const e = director.update(dt, typeof now === 'function' ? now(t) : now); if (e) out.push({ t, ...e }); }
  return out;
}

test('açılışta en az 10 sn tehdit yok, ilki yalnızca duyulan dron, sonra top, piyade en son', () => {
  const events = run(createDirector(), 120, (t) => ({ index: Math.min(2, Math.floor(t / 4) - 1), busy: false, fighting: false }));
  assert.ok(events[0].t >= 10 && events[0].t >= OPENING - 1);
  assert.deepEqual(events.slice(0, 3).map((e) => e.type), ['ghost', 'shell', 'infantry']);
  for (let i = 1; i < 3; i++) assert.ok(events[i].t - events[i - 1].t >= 2);
});

test('tehdit bitince sessizlik olur; sıradaki olay beklemeden gelmez', () => {
  const director = createDirector({ 0: [{ type: 'infantry', delay: 1 }, { type: 'drone', delay: 1 }] });
  const first = run(director, 20, { index: 0, busy: false }).at(0);
  assert.equal(first.type, 'infantry');
  const again = createDirector({ 0: [{ type: 'infantry', delay: 1 }, { type: 'drone', delay: 1 }] });
  run(again, 2, { index: 0, busy: false });
  assert.deepEqual(run(again, 30, { index: 0, busy: true }), []);
  assert.ok(run(again, 30, { index: 0, busy: false })[0].t >= QUIET - 0.1);
});

test('aynı siperde sonsuza dek kalınmaz: top yaklaşarak siperi bulur, yer değiştirince kesilir', () => {
  const director = createDirector({});
  const shells = run(director, OPENING + CAMP + 25, { index: 4, busy: false, fighting: false });
  assert.deepEqual(shells.slice(0, 3).map((e) => e.at), [-8, -4, 0]);
  assert.deepEqual(run(director, CAMP - 2, { index: 5, busy: false, fighting: false }), []);
});

test('senaryo yalnızca bilinen olayları kullanır, sessiz siper bırakır', () => {
  for (const list of Object.values(SCRIPT)) for (const e of list) assert.ok(['ghost', 'shell', 'infantry', 'drone'].includes(e.type));
  assert.ok([4, 9, 12, 14].every((i) => !SCRIPT[i]));
});

test('asker listesi: en az 20 farklı kişi, torba bitmeden tekrar yok', () => {
  assert.ok(new Set(SOLDIERS.map((s) => s.name)).size >= 20);
  const next = createRoster(), seen = new Set(SOLDIERS.map(() => next().name));
  assert.equal(seen.size, SOLDIERS.length);
  assert.equal(metres(84.9), 84); assert.equal(metres(171), 160);
});

test('bozuk ceset kaydı yok sayılır', () => {
  for (const bad of [null, '', '{', '[]', '{"x":"5","name":"A"}', '{"x":-3,"name":"A"}', '{"x":900,"name":"A"}', '{"x":5}', 'null', '{"x":1e999,"name":"A"}']) assert.equal(parseCorpse(bad), null, String(bad));
  assert.deepEqual(parseCorpse('{"x":42.5,"name":"Danilo","ammo":17}'), { x: 42.5, name: 'Danilo', ammo: 17 });
  assert.equal(parseCorpse('{"x":4,"name":"A","ammo":99999}').ammo, 90);
  assert.equal(parseCorpse('{"x":4,"name":"A","ammo":"çok"}').ammo, 0);
});

test('hareket: hızlı kaydırma koşu ya da yatıştır ve hiç ateş etmez', () => {
  for (const [dx, dy, name] of [[60, 8, 'dash'], [6, 60, 'prone']]) {
    const g = createGestures();
    g.down(1, 100, 100, 0);
    for (let i = 1; i <= 6; i++) { g.move(1, 100 + dx * i / 6, 100 + dy * i / 6, i * 0.02); assert.equal(g.armed(i * 0.02), false); }
    g.up(1, 100 + dx, 100 + dy, 0.13);
    assert.deepEqual(g.events, ['tap', name]);
    assert.equal(g.holding(0.14), false);
  }
});

test('hareket: basılı tutup kaydırmak nişandır, koşu sayılmaz', () => {
  const g = createGestures();
  g.down(1, 100, 100, 0);
  assert.equal(g.holding(0), true, 'basınca aynı anda doğrulur');
  assert.equal(g.armed(0.12), true);
  for (let t = 0.3; t < 0.5; t += 0.02) g.move(1, 100 + (t - 0.3) * 1500, 100, t);
  assert.deepEqual(g.events, ['tap']);
  assert.ok(g.aim.x > 350 && g.armed(0.5));
  g.up(1, 400, 100, 1.2);
  assert.equal(g.holding(1.21), false);
});

test('hareket: kısa dokunuş bir mermi borçlanır; ikinci parmak ateşi bozmadan koşturur', () => {
  const g = createGestures();
  g.down(1, 50, 50, 0); g.up(1, 50, 50, 0.05);
  assert.ok(g.holding(0.3) && g.armed(0.3));
  g.fired();
  assert.equal(g.holding(0.31), false);

  g.down(1, 50, 50, 1); g.down(2, 200, 200, 1.5); g.move(2, 260, 205, 1.6);
  assert.equal(g.events.at(-1), 'dash');
  assert.ok(g.holding(1.6) && g.aim.x === 50);
});

test('hareket: fare hızlı nişan alınca koşmaz, çek-bırak yapınca koşar', () => {
  const g = createGestures();
  g.down(1, 0, 0, 0, 'mouse'); g.move(1, 150, 0, 0.1); g.move(1, 160, 5, 0.6);
  assert.ok(g.armed(0.6)); g.up(1, 160, 5, 0.7);
  assert.deepEqual(g.events, ['tap']);
  g.down(1, 0, 0, 1, 'mouse'); g.move(1, 120, 5, 1.1); g.up(1, 130, 5, 1.15);
  assert.equal(g.events.at(-1), 'dash');
});
