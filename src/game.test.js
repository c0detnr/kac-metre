import test from 'node:test';
import assert from 'node:assert/strict';
import { CALM, CAMP, ENEMY, PLAYER, SOLDIERS, WAVES, WEAPONS, aimError, blastHits, createBag, createDirector, createLoadout, jamChance, lob, nextCover, parseBest, parseForce, passDistance, pickFoe, pickPost, recoilImpulse, trace, waveAt, wound } from './rules.js';
import { createControls } from './input.js';
import { FEEDS } from './rifle.js';

test('silahların geri tepme ritmi ve üst sınırı', () => {
  for (const [id, gun] of Object.entries(WEAPONS)) {
    assert.ok(gun.recovery > 0 && recoilImpulse(id, 1) > 0);
    assert.equal(recoilImpulse(id, 7), recoilImpulse(id, 90));
    assert.equal(recoilImpulse(id, 3) > recoilImpulse(id, 1), gun.bloom > 0);
  }
  assert.ok(WEAPONS.aug.recovery > WEAPONS.m416.recovery);
  assert.ok(recoilImpulse('shotgun', 1) > recoilImpulse('m416', 1));
});

const flat = () => 0;
const none = { covers: { raycast: () => null }, targets: [], groundY: flat };
const v = (x, y, z) => ({ x, y, z });

test('dalgalar sertleşir, tablo bitince de sürer', () => {
  for (let n = 2; n < 15; n++) {
    const a = waveAt(n - 1), b = waveAt(n);
    assert.ok(b.count >= a.count && b.ready <= a.ready && b.miss <= a.miss && b.shooters >= a.shooters, `dalga ${n}`);
    assert.ok(b.shooters <= 3 && b.ready >= 0.5);
  }
  assert.equal(waveAt(1).count, WAVES[0].count);
});

test('ilk dalga 1 sn içinde, temizlenince sessizlik ve sonra gökten gelen', () => {
  const d = createDirector(), seen = [];
  let t = 0;
  const run = (s, now) => { for (let i = 0; i < s * 30; i++) { t += 1 / 30; const e = d.update(1 / 30, now()); if (e) seen.push([e.type, t, e.n]); } };
  let i = 0;
  const now = (cleared) => () => ({ cover: Math.floor(i++ / 300), cleared });
  run(1, now(false));
  assert.deepEqual([seen[0][0], seen[0][2]], ['wave', 1]);
  run(10, now(false));
  assert.equal(seen.length, 1);
  run(CALM + 1, now(true));
  assert.deepEqual(seen.map((s) => s[0]), ['wave', 'calm', 'wave']);
  assert.ok(seen[2][1] - seen[1][1] >= CALM - 0.1);
  run(CALM + 3, now(true)); // ikinci dalga bitince dron
  assert.deepEqual(seen.slice(3, 5).map((s) => s[0]), ['calm', 'drone']);
});

test('aynı siperde kalana önce yanına, sonra üstüne top gelir; yer değişince sıfırlanır', () => {
  const d = createDirector(), shells = [];
  const run = (s, cover) => { for (let i = 0; i < s * 30; i++) { const e = d.update(1 / 30, { cover, cleared: false }); if (e?.type === 'shell') shells.push(e.off); } };
  run(CAMP - 1, 0); run(CAMP - 1, 1);
  assert.equal(shells.length, 0);
  run(10, 1);
  assert.deepEqual(shells, [6, 0]);
});

test('mermi en yakına çarpar: siper, asker, zemin', () => {
  const man = { hitTest: () => ({ part: 'torso', t: 0.6 }) };
  const cover = (t) => ({ raycast: () => ({ cover: {}, t }) });
  const a = v(0, 1.4, 0), b = v(0, 1.4, -40);
  assert.equal(trace(a, b, { ...none, targets: [man], covers: cover(0.4) }).kind, 'cover');
  assert.equal(trace(a, b, { ...none, targets: [man], covers: cover(0.8) }).kind, 'target');
  assert.equal(trace(a, b, none), null);
  const g = trace(a, v(0, -1.4, -40), none);
  assert.ok(g.kind === 'ground' && Math.abs(g.t - 0.5) < 0.01);
  assert.equal(trace(a, b, { ...none, targets: [man], props: { hitTest: () => ({ prop: 1, t: 0.2 }) } }).kind, 'prop');
});

test('yakın geçen mermi', () => {
  assert.ok(Math.abs(passDistance(v(0, 1, -30), v(0, 1, 10), 0.5, 1, 0) - 0.5) < 1e-9);
  assert.equal(passDistance(v(0, 1, -30), v(0, 1, -20), 0, 1, 0), 20); // sipere çarpan mermi yanından geçmez
});

test('düşman ilk mermide ıskalar, açıkta durana giderek yaklaşır, bastırılınca açılır', () => {
  const opts = { fresh: true, distance: 25, rnd: () => 0 };
  let e = aimError(0, opts);
  assert.ok(e >= 0.7);
  assert.ok(aimError(0, { ...opts, suppressed: 1 }) > e * 1.9);
  let n = 0;
  while (e > 0.25) { e = aimError(e, { fresh: false }); n++; }
  assert.ok(n >= ENEMY.burst[0], `${n} mermi: ilk seri isabet etmez`);
});

test('yara: baş öldürür, gövde iki, aynı uzuv üst üste koparır', () => {
  const man = () => ({ hp: 1, limbs: {} }), high = () => 0.9, lowRnd = () => 0.1;
  assert.equal(wound(man(), 'head', 1, lowRnd).state, 'dead');
  const a = man();
  assert.equal(wound(a, 'torso', 1, high).state, 'alive');
  assert.equal(wound(a, 'torso', 1, high).state, 'dead');
  const b = man();
  assert.deepEqual(wound(b, 'legL', 1, lowRnd), { state: 'alive', sever: false });
  assert.deepEqual(wound(b, 'legL', 1, lowRnd), { state: 'crawl', sever: true });
});

test('patlama uzaklıkla azalır, sağlam siper bir isabet keser', () => {
  assert.deepEqual([1, 3, 5, 9].map((d) => blastHits(d, 1.9)), [3, 2, 1, 0]);
  assert.equal(blastHits(3, 1.9, true), 1);
  assert.equal(blastHits(0.5, 1.9, true), 3);
});

test('tutukluk kısa seride olmaz, sağanakta artar', () => {
  assert.equal(jamChance(9, true), 0);
  assert.ok(jamChance(28, false) > jamChance(12, false) && jamChance(12, true) > jamChance(12, false));
});

test('koşu ayakta kalan ilk sipere, hepsi yıkıksa yanındakine', () => {
  const spots = [0, 1, 2, 3], state = [1, 1, 0.1, 0.9];
  assert.equal(nextCover(spots, 1, 1, (i) => state[i]), 3);
  assert.equal(nextCover(spots, 1, 1, () => 0), 2);
  assert.equal(nextCover(spots, 3, 1, () => 1), -1);
});

test('iki silah: boş yere girer, doluysa eldekiyle değişir, mermisi silahla gider', () => {
  const g = createLoadout();
  assert.ok(!g.swap() && !g.spent); // sırt boş
  assert.deepEqual(g.take('aug'), { how: 'back', dropped: null });
  assert.deepEqual([g.gun.weapon, g.back.weapon], ['m416', 'aug']);
  g.gun.mag = 4;
  const { how, dropped } = g.take('sniper');
  assert.equal(how, 'hand');
  assert.deepEqual(dropped, { weapon: 'm416', mag: 4, reserve: WEAPONS.m416.reserve, optic: 'reddot' });
  assert.deepEqual([g.gun.weapon, g.back.weapon], ['sniper', 'aug']);
  g.take(dropped.weapon, { mag: dropped.mag, reserve: dropped.reserve }); // geri alınca mermisi aynı
  assert.deepEqual([g.gun.weapon, g.gun.mag], ['m416', 4]);
  assert.ok(g.swap()); assert.equal(g.gun.weapon, 'aug');
  assert.ok(g.swap()); assert.equal(g.gun.weapon, 'm416'); // yalnızca ikisi arasında
  assert.equal(g.slots.length, 2);
});

test('iki silah: aynısı mermi olur, şarjör yedekten dolar, biten silah ötekine geçirir', () => {
  const g = createLoadout();
  g.gun.reserve = 10; g.gun.mag = 25;
  assert.equal(g.take('m416', { mag: 5, reserve: 5 }).how, 'ammo');
  assert.deepEqual([g.back, g.gun.reserve], [null, 20]);
  g.load(); assert.deepEqual([g.gun.mag, g.gun.reserve], [30, 15]);
  assert.ok(!g.canLoad);
  g.gun.mag = g.gun.reserve = 0;
  assert.ok(!g.spent); // öteki yok
  g.take('launcher'); assert.ok(g.spent);
  g.refill();
  assert.deepEqual([g.gun.reserve, g.back.reserve], [WEAPONS.m416.pack, WEAPONS.launcher.reserve + WEAPONS.launcher.pack]);
  assert.ok(!g.spent && g.canLoad);
});

test('şarjörler: her biri mermisini korur, en dolusu takılır, yarımlar birleşmez, boş atılır', () => {
  const g = createLoadout({ magazines: true }), total = () => g.left(g.gun);
  assert.deepEqual([g.gun.mag, g.gun.spares], [30, [30, 30, 30]]);
  g.gun.mag = 12; g.gun.spares = [20, 7]; const all = total();
  assert.equal(g.next, 20); g.load();
  assert.deepEqual([g.gun.mag, g.gun.spares, total()], [20, [12, 7], all]);
  g.gun.mag = 0; g.load(); assert.deepEqual([g.gun.mag, g.gun.spares], [12, [7]]);
  g.gun.mag = 0; g.load(); assert.deepEqual([g.gun.mag, g.gun.spares], [7, []]);
  assert.ok(!g.canLoad); g.load(); assert.equal(g.gun.mag, 7); // yedek yoksa eldeki kalır
  // Bırakıp geri alma ve silah değiştirme sayıyı bozmaz
  g.gun.spares = [9]; g.take('aug'); g.swap(); g.swap();
  const { dropped } = g.take('sniper');
  g.take('m416', dropped); assert.deepEqual([g.gun.weapon, g.gun.mag, g.gun.spares], ['m416', 7, [9]]);
  // Aynı silahın şarjörleri ayrı ayrı yeleğe girer; ikmal yalnız dolu şarjör getirir, yelek dolunca en boşu kalır
  assert.equal(g.take('m416', { mag: 5, spares: [22] }).how, 'ammo');
  assert.deepEqual(g.gun.spares, [22, 9, 5]);
  g.refill(); assert.deepEqual(g.gun.spares, [30, 30, 30, 22, 9, 5]);
  g.refill(); assert.deepEqual(g.gun.spares, [30, 30, 30, 30, 30, 30]);
  assert.equal(g.gun.mag, 7);
});

test('şarjörler: pompalı ve RPG tek tek dolar, her silahın yedeği yeleğe sığar', () => {
  for (const [weapon, w] of Object.entries(WEAPONS)) {
    const g = createLoadout({ magazines: true });
    g.issue(weapon); assert.equal(!!g.gun.spares, !w.loose);
    assert.ok((w.loose ? w.reserve : w.reserve / w.mag) <= w.vest && Number.isInteger(w.pack / w.mag));
    if (w.loose) { g.gun.mag = 0; g.load(); assert.deepEqual([g.gun.mag, g.gun.reserve], [w.mag, w.reserve - w.mag]); g.refill(); g.refill(); assert.ok(g.gun.reserve <= w.vest); }
    if (FEEDS[weapon].at) assert.equal(FEEDS[weapon].n, w.mag, 'modeldeki fişek sayısı');
  }
});

test('Altı silah yerde, elde ve sırtta yalnız kırmızı nokta taşır', () => {
  for (const weapon of Object.keys(WEAPONS)) {
    const g = createLoadout();
    assert.equal(g.sight, 'reddot');
    if (weapon === g.gun.weapon) continue;
    g.take(weapon, { mag: 1, reserve: 0, optic: 'x3' });
    assert.equal(g.back.optic, 'reddot');
    g.swap();
    assert.equal(g.sight, 'reddot');
    assert.equal(g.gun.mag, 1);
    const replacement = weapon === 'aug' ? 'mg' : 'aug';
    assert.equal(g.take(replacement).dropped.optic, 'reddot');
    assert.equal(g.sight, 'reddot');
  }
});

test('silah tablosu: keskin nişancı gövdeden tek atış, M416 iki', () => {
  const shots = (w) => { const b = { hp: 1, limbs: {} }; let n = 1; while (wound(b, 'torso', WEAPONS[w].damage, () => 0.9).state === 'alive') n++; return n; };
  assert.deepEqual(['sniper', 'm416', 'aug', 'mg'].map(shots), [1, 2, 2, 2]);
});

test('dost: oyuncunun iki yanını kapatmaz, yıkık ve dolu siperi seçmez; düşman hedefi bölünür', () => {
  const none = () => false, all = () => true;
  assert.equal(pickPost(17, 8, 7, all, none), 7);
  assert.equal(pickPost(17, 8, 9, all, (i) => i === 7), 10); // 7 dolu: 9 oyuncuya kalır
  assert.equal(pickPost(17, 8, 9, all, (i) => i === 9), 11); // dostlar yan yana durmaz
  assert.equal(pickPost(17, 8, 9, (i) => i !== 7, none), 10);
  assert.equal(pickPost(17, 8, 8, none, none), -1);
  assert.equal(nextCover([0, 1, 2], 0, 1, () => 1, (i) => i === 1), 2);
  const foes = ['ben', 'a', 'b'];
  assert.equal(pickFoe(foes, 0, () => 0.5), 'ben');
  assert.equal(pickFoe(foes, 1, () => 0.5), 'b');
  assert.equal(pickFoe(['ben'], 5, () => 0.99), 'ben');
});

test('bomba hedefe düşer', () => {
  const o = {}, a = v(0, 1.7, -12), b = v(1, 0, 0);
  lob(a, b, 1.1, o);
  assert.ok(Math.abs(a.y + o.y * 1.1 - 4.9 * 1.21 - b.y) < 1e-9 && Math.abs(a.z + o.z * 1.1) < 1e-9);
});

test('askerler: en az 20 farklı ad, torba bitmeden tekrar yok', () => {
  assert.ok(new Set(SOLDIERS.map((s) => s.name)).size >= 20);
  const next = createBag(SOLDIERS), seen = new Set(SOLDIERS.map(() => next().name));
  assert.equal(seen.size, SOLDIERS.length);
});

test('bozuk kayıt ve adres satırı oyunu bozmaz', () => {
  for (const bad of [null, '', '{', 'NaN', '-3', '2.5', '99999', 'undefined']) assert.equal(parseBest(bad), 0);
  assert.equal(parseBest('6'), 6);
  assert.deepEqual(parseForce('?map=x&time=1&wave=abc', ['forest']), { map: null, time: null, weather: null, wave: 1 });
  assert.deepEqual(parseForce('?map=forest&time=night&weather=rain&wave=5', ['forest']), { map: 'forest', time: 'night', weather: 'rain', wave: 5 });
});

// ---- Girdi ----
test('fare: sağ tuş kaldırır, sol tuş ateş eder, hareket bakışı döndürür', () => {
  const c = createControls();
  c.mouse(2, true, 0); assert.ok(c.stand && !c.fire(1));
  c.mouse(0, true); assert.ok(c.fire(1));
  c.turn(100, -50); assert.ok(c.look.yaw > 0 && c.look.pitch > 0);
  c.mouse(2, false, 1); assert.ok(!c.stand && c.fire(1));
});

test('dokunma: sağ yarı kaldırır ve nişan alır, sol yarı ateş eder, birbirine karışmaz', () => {
  const c = createControls();
  c.touch(1, 700, 200, 0, 844); c.touch(2, 100, 200, 0, 844);
  assert.ok(c.stand);
  assert.ok(!c.fire(0.03) && c.fire(0.1));
  c.drag(1, 760, 190, 0.1);
  assert.ok(c.look.yaw > 0);
  c.lift(1, 0.5); assert.ok(!c.stand && c.fire(0.5));
  c.lift(2, 0.6); assert.ok(!c.fire(0.6));
});

test('hızlı yana kaydırma siper değiştirir ve ateş etmez; ateş ederken kayan parmak kaydırma sayılmaz', () => {
  const c = createControls(); // tek mermi bile çıkmasın
  c.touch(1, 200, 200, 0, 844);
  for (let i = 1; i <= 8; i++) { c.drag(1, 200 - i * 8, 200, i * 0.02); assert.ok(!c.fire(i * 0.02)); }
  assert.deepEqual(c.events.filter((e) => e !== 'tap'), ['left']);
  c.lift(1, 0.2); assert.ok(!c.fire(0.2));
  c.events.length = 0;
  c.touch(2, 200, 200, 1, 844);
  c.drag(2, 300, 200, 1.5);
  assert.ok(c.fire(1.5));
  assert.deepEqual(c.events, ['tap']);
});

test('kısa dokunuş tek mermi borçlanır, atınca düşer', () => {
  const c = createControls();
  c.touch(1, 100, 200, 0, 844); c.lift(1, 0.05);
  assert.ok(c.fire(0.1)); c.fired(); assert.ok(!c.fire(0.12));
});

test('sağ tuş: basılı omuz, kısa basış nişangâh, yine kısa basış çömelir', () => {
  const c = createControls();
  c.mouse(2, true, 1); assert.ok(c.stand && !c.sighted(1)); // gecikmesiz omuz
  c.mouse(2, false, 1.1); assert.ok(c.stand && c.sighted(1.1));
  c.mouse(2, true, 3); assert.ok(c.stand && c.sighted(3.1));
  c.mouse(2, false, 3.1); assert.ok(!c.stand && !c.sighted(3.1));
  c.mouse(2, true, 5); c.mouse(2, false, 6); assert.ok(!c.stand); // uzun basış açık kalmaz
  c.mouse(2, true, 7); c.mouse(2, false, 7.1);
  c.mouse(2, true, 8); assert.ok(!c.sighted(8.5) && c.stand); c.mouse(2, false, 8.5); assert.ok(!c.stand); // nişangâhtayken uzun basış omza döner
  c.pad('sight', true); assert.ok(c.stand && c.sighted(9)); c.closeSight(); assert.ok(!c.stand);
});

test('silah tuşları', () => {
  const c = createControls();
  c.key('Digit1', true); c.key('Digit2', true); c.pad('swap', true);
  assert.deepEqual(c.events, ['slot0', 'slot1', 'swap']);
});

test('sarma süresi kanamadan kısa', () => assert.ok(PLAYER.wrap * 3 < PLAYER.bleed));

test('serbest hareket: yön tuşları birleşir, çapraz hızlanmaz, Space sipere geçer', () => {
  const c = createControls({ free: true }), m = {};
  c.key('KeyW', true); c.key('KeyD', true); c.key('ShiftLeft', true);
  c.move(m);
  assert.ok(Math.abs(Math.hypot(m.x, m.z) - 1) < 1e-9 && m.x > 0 && m.z > 0 && m.sprint);
  c.key('ArrowUp', true); c.key('KeyW', false); // iki tuş aynı yön: biri bırakılınca yürüyüş sürer
  assert.ok(c.move(m).z > 0);
  c.key('Space', true); c.key('KeyA', true);
  assert.deepEqual(c.events, ['cover']);
  c.reset();
  assert.deepEqual([c.move(m).x, m.z, m.sprint], [0, 0, false]);
});
