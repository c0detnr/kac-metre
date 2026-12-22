// Oynanışın saf mantığı: THREE'siz, DOM'suz. Testi game.test.js.

// ---- Denge ----
export const PLAYER = { hits: 3, mag: 30, reserve: 60, run: 4.4, tired: 2.9, rate: 0.092, reload: 2.3 };
export const ENEMY = {
  run: 3.3, rate: 0.11,
  ready: 0.85, // doğrulup ilk mermiye kadar geçen okunur hazırlık (sn)
  missStart: [0.72, 1.05], // ilk merminin hedeften sapması (m)
  settle: 0.85, // açıkta duran oyuncuya her atışta sapma bu oranla küçülür
  hide: [1.2, 2.6], // iki seri arasında siperde kalma (sn)
  burst: [3, 5], // açıktaki oyuncuya seri uzunluğu
  press: [5, 8], // siperdeki oyuncuya: vurmak için değil, siperi yemek için
  power: 0.7, // siper aşındırma; oyuncununki 1
};
export const CAMP = 42; // aynı siperde bu kadar saniye kalana top ayarlanır
export const QUIET = 7; // iki tehdit arasındaki en kısa sessizlik (sn)
export const OPENING = 14; // dokunuştan ilk (yalnızca duyulan) tehdide kadar (sn)

export const lerp = (a, b, k) => a + (b - a) * k;
export const range = ([a, b], rnd = Math.random) => lerp(a, b, rnd());

// ---- Askerler ----
// Adlar bilerek karışık; hiçbiri bir yeri göstermez.
export const SOLDIERS = [
  ['Danilo', 23, 'Fırıncıydı.'], ['İlyas', 31, 'Otobüs şoförüydü.'], ['Marek', 19, 'Lise yeni bitmişti.'], ['Teo', 27, 'Çatı ustasıydı.'],
  ['Kerim', 34, 'İki kızı vardı.'], ['Anselm', 22, 'Klarnet çalardı.'], ['Yunus', 26, 'Balıkçıydı.'], ['Viktor', 41, 'Tarih öğretmeniydi.'],
  ['Emre', 20, 'Bisiklet tamir ederdi.'], ['Luca', 29, 'Berberdi.'], ['Oskar', 24, 'Yüzmeyi yeni öğrenmişti.'], ['Selim', 37, 'Marangozdu.'],
  ['Henrik', 21, 'Postacıydı.'], ['Baran', 28, 'Arıları vardı.'], ['Nikola', 33, 'Tramvay sürerdi.'], ['Cemil', 45, 'Kendi yerine oğlu gitmesin istedi.'],
  ['Pavel', 25, 'Aşçı yamağıydı.'], ['Tomas', 30, 'Saat tamir ederdi.'], ['Rıza', 22, 'Nişanlıydı.'], ['Aleks', 18, 'Yaşını büyük söylemişti.'],
  ['Matei', 36, 'Kitapçıydı.'], ['Levent', 27, 'Kaleciydi.'], ['Simon', 32, 'Veterinerdi.'], ['Davut', 39, 'Bağ budardı.'],
  ['Jonas', 23, 'Mektup yazmayı sevmezdi.'], ['Haluk', 29, 'Sinemada makinistti.'],
].map(([name, age, was]) => ({ name, age, was }));

/** Torbadan çeker: hepsi bitmeden kimse tekrar etmez. */
export function createRoster(rnd = Math.random) {
  let bag = [];
  return () => {
    if (!bag.length) bag = [...SOLDIERS];
    return bag.splice(Math.floor(rnd() * bag.length), 1)[0];
  };
}
export const metres = (x, length = 160) => Math.max(0, Math.min(length, Math.floor(x)));

/** localStorage'daki son asker. Bozuk ya da elle değiştirilmiş veri yok sayılır. */
export function parseCorpse(text, length = 160) {
  try {
    const c = JSON.parse(text);
    if (!c || !Number.isFinite(c.x) || c.x < 0 || c.x > length || typeof c.name !== 'string') return null;
    const ammo = Number.isInteger(c.ammo) ? Math.max(0, Math.min(PLAYER.mag + PLAYER.reserve, c.ammo)) : 0;
    return { x: c.x, name: c.name.slice(0, 20), ammo };
  } catch { return null; }
}

// ---- Mermi ----
/** Zemine giriş oranı (0..1) ya da 2. */
export function groundHit(from, to, groundY) {
  const n = Math.max(1, Math.ceil(Math.abs(to.x - from.x) / 0.5));
  const under = (t) => lerp(from.y, to.y, t) < groundY(lerp(from.x, to.x, t));
  for (let i = 1; i <= n; i++) {
    if (!under(i / n)) continue;
    let a = (i - 1) / n, b = i / n;
    for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (under(m)) b = m; else a = m; }
    return b;
  }
  return 2;
}

/** Yoldaki ilk şey: siper, hedef, zemin ya da hiçbiri. Vurulma yalnızca buradan çıkar; olasılık yoktur. */
export function trace(from, to, { covers, targets, groundY }) {
  const c = covers.raycast(from, to);
  let hit = c ? { kind: 'cover', t: c.t, cover: c.cover } : null;
  for (const target of targets) {
    const h = target.hitTest(from, to);
    if (h && (!hit || h.t < hit.t)) hit = { kind: 'target', t: h.t, target, part: h.part };
  }
  const g = groundHit(from, to, groundY);
  if (g <= 1 && (!hit || g < hit.t)) hit = { kind: 'ground', t: g };
  return hit;
}

/** Düşmanın sapması (m, + yukarı). Hedef yeni göründüyse geniş başlar, her atışta daralır. */
export function aimError(prev, { fresh, distance, rnd = Math.random }) {
  if (fresh) return range(ENEMY.missStart, rnd) * Math.max(0.6, Math.min(1.2, distance / 10)) * (rnd() < 0.7 ? 1 : -1);
  return prev * ENEMY.settle;
}

/** Düşmanın aldığı mermi. body: { hp, limbs }. Dönüş: 'alive' | 'crawl' | 'dead'; sever: aynı uzva üçüncü isabet. */
export function wound(body, part, rnd = Math.random) {
  body.hp -= part === 'head' ? 9 : part === 'torso' ? 0.55 : 0.36;
  const limb = part !== 'head' && part !== 'torso';
  const n = limb ? (body.limbs[part] = (body.limbs[part] ?? 0) + 1) : 0;
  const sever = n >= 2 && rnd() < 0.5;
  const state = body.hp > 0 && !(sever && part.startsWith('leg')) ? 'alive' : part !== 'head' && rnd() < 0.45 ? 'crawl' : 'dead';
  return { state, sever };
}

/** Patlamanın isabet sayısı (0..3). size: dron bombası 1.3, top mermisi 2. Yatmak ve arada sağlam siper birer isabet azaltır. */
export function blastHits(distance, size, { prone = false, shielded = false } = {}) {
  const d = distance / size, hits = d < 1.15 ? 3 : d < 2 ? 2 : d < 3 ? 1 : 0;
  return Math.max(0, hits - (prone && d > 0.6 ? 1 : 0) - (shielded && d > 0.6 ? 1 : 0));
}

// ---- Tempo ----
// Sipere ilk varışta sıraya giren olaylar. Boş kalan siperler bilerek sessizdir.
export const SCRIPT = {
  '-1': [{ type: 'ghost', delay: OPENING }],
  1: [{ type: 'shell', delay: 4, cover: 0 }],
  2: [{ type: 'infantry', delay: 2.5, count: 2, flare: true }],
  3: [{ type: 'drone', delay: 6, bombs: 1 }],
  5: [{ type: 'infantry', delay: 3, count: 2 }],
  6: [{ type: 'shell', delay: 5, at: -5 }, { type: 'shell', delay: 5, at: 0, chained: true }],
  7: [{ type: 'infantry', delay: 2, count: 3, flare: true }],
  8: [{ type: 'drone', delay: 5, bombs: 2 }],
  10: [{ type: 'infantry', delay: 2, count: 3 }],
  11: [{ type: 'shell', delay: 4, at: 0 }],
  13: [{ type: 'infantry', delay: 2, count: 2, flare: true }, { type: 'drone', delay: 5, bombs: 1 }],
  15: [{ type: 'infantry', delay: 2, count: 3, flare: true }],
  16: [{ type: 'shell', delay: 3, at: -5 }, { type: 'shell', delay: 4, at: 0, chained: true }],
};

/**
 * Olayları sırayla ve arada en az QUIET sn sessizlik bırakarak verir; aynı siperde oyalanana top ayarlar.
 * update(dt, { index, busy, fighting }) → olay | null
 */
export function createDirector(script = SCRIPT) {
  const queue = [], seen = new Set();
  let time = 0, quiet = QUIET, wait = 0, index = null, stay = 0, ranging = 0, nextRange = 0;
  return {
    get stay() { return stay; },
    update(dt, now) {
      time += dt;
      if (now.index !== index) {
        index = now.index; stay = 0; ranging = 0; nextRange = 0;
        if (!seen.has(index)) { seen.add(index); for (const e of script[index] ?? []) queue.push({ ...e, from: index }); }
      }
      quiet = now.busy ? 0 : quiet + dt;
      if (time > OPENING) stay += dt * (now.fighting ? 0.6 : 1);
      // Oyalanana top: iki uyarı atışı, üçüncüsü siperin üstüne
      if (stay > CAMP && time > nextRange) {
        nextRange = time + 6.5;
        ranging = Math.min(3, ranging + 1);
        return { type: 'shell', at: [-8, -4, 0][ranging - 1], ranging };
      }
      if (now.busy || !queue.length) { wait = 0; return null; }
      // Durmadan koşan, arkada bıraktığı olayları sıkışık bulur
      const next = queue[0], hurry = 1 + queue.filter((e) => e.from < index).length;
      wait += dt * hurry;
      if (wait < next.delay || (quiet < QUIET / hurry && !next.chained)) return null;
      wait = 0;
      return queue.shift();
    },
  };
}
