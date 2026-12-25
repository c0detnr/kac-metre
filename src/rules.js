// Oynanışın saf mantığı: THREE'siz, DOM'suz. Noktalar yalnızca {x, y, z} ister. Testi game.test.js.

// ---- Dalgalar ----
// count: toplam düşman · alive: aynı anda sahadaki · shooters: aynı anda nişan alan · ready: ateşten önceki okunur hazırlık (sn)
// miss: ilk sapmanın çarpanı · advance: ilerlemeden önce bekleme (sn) · bomb: yakındakiler bomba atar · after: dalga bitince gökten gelen
export const WAVES = [
  { count: 4, alive: 2, shooters: 1, ready: 1.15, miss: 1.35, advance: 7, bomb: false, after: null },
  { count: 6, alive: 3, shooters: 2, ready: 1.0, miss: 1.15, advance: 5.5, bomb: false, after: 'drone' },
  { count: 8, alive: 3, shooters: 2, ready: 0.9, miss: 1, advance: 4.5, bomb: true, after: 'shell' },
  { count: 9, alive: 4, shooters: 2, ready: 0.85, miss: 0.97, advance: 4, bomb: true, after: 'drone' },
  { count: 11, alive: 4, shooters: 3, ready: 0.82, miss: 0.92, advance: 3.5, bomb: true, after: 'shell' },
  { count: 13, alive: 5, shooters: 3, ready: 0.75, miss: 0.82, advance: 3, bomb: true, after: 'drone' },
  { count: 15, alive: 6, shooters: 3, ready: 0.7, miss: 0.75, advance: 2.6, bomb: true, after: 'shell' },
];
/** Tablo bitince son satır yavaşça sertleşir. */
export function waveAt(n) {
  const last = WAVES.length, row = WAVES[Math.min(n, last) - 1], over = Math.max(0, n - last);
  return { ...row, count: row.count + over * 2, ready: Math.max(0.5, row.ready - over * 0.04), miss: Math.max(0.5, row.miss - over * 0.05), after: over % 2 ? 'drone' : row.after };
}
export const WAVE_LIMIT = 50; // bu süre dolunca kalanlar varken de sıradaki gelir (sn)
export const CALM = 5; // dalga arası (sn)
export const CAMP = 26; // aynı siperde bu kadar kalana top ayarlanır (sn)

// ---- Denge ----
export const PLAYER = {
  hits: 3, run: 5.2, raise: 0.2, unjam: 1,
  wrap: 2, bleed: 12, // turnike sarma ve sarılmayan kanamanın öldürme süresi (sn)
};
// Tüm silahlarda sabit 1× refleks nişangâh.
export const OPTICS = {
  reddot: { name: 'Kırmızı nokta', tag: '1×', zoom: 1, open: 0.05 },
};
export const SIGHTED = { spread: 0.7, climb: 0.8 }; // nişangâhtan bakarken
// Silahlar tek yerde. damage: gövdeye göre çarpan (1.82 ve üstü gövdeden tek atış) · rate: atış arası (sn) · spread: omuzdan sapma (radyan)
// bloom: her atışta eklenen sapma · climb: tepme (radyan) · power: siper aşındırma · mag/reserve/pack: şarjör, ilk yedek, paketten gelen
// vest: serbest oyunda yeleğin aldığı yedek (şarjör; loose olanda tek tek fişek ya da roket)
export const WEAPONS = {
  m416: { recovery: 11, impulse: 1.14, name: 'M416', damage: 1, rate: 0.088, spread: 0.0018, bloom: 0.0016, climb: 0.0105, power: 1, mag: 30, reserve: 90, pack: 90, vest: 6, reload: 2.3, sight: 'reddot' },
  aug: { recovery: 13, impulse: 0.84, name: 'AUG', damage: 1.05, rate: 0.1, spread: 0.0007, bloom: 0.0009, climb: 0.0075, power: 1, mag: 30, reserve: 60, pack: 60, vest: 6, reload: 2.6, sight: 'reddot' },
  sniper: { recovery: 5, impulse: 2.05, name: 'Keskin nişancı', damage: 2, rate: 1.3, spread: 0.012, scoped: 0.0002, bloom: 0, climb: 0.045, power: 3, mag: 5, reserve: 15, pack: 10, vest: 6, reload: 2.8, bolt: 1.05, sight: 'reddot' },
  mg: { recovery: 7, impulse: 0.92, name: 'Makineli', damage: 1.2, rate: 0.074, spread: 0.007, bloom: 0.0014, climb: 0.0085, power: 1.3, mag: 90, reserve: 90, pack: 90, vest: 3, reload: 3.4, sight: 'reddot' },
  shotgun: { recovery: 6, impulse: 2.35, name: 'Pompalı', damage: 0.6, rate: 0.62, spread: 0.03, bloom: 0, climb: 0.05, power: 0.6, mag: 8, reserve: 24, pack: 16, vest: 32, loose: true, reload: 2.8, pellets: 8, sight: 'reddot' },
  launcher: { recovery: 4, impulse: 1.7, name: 'RPG', damage: 0, rate: 0.6, spread: 0.002, bloom: 0, climb: 0.06, power: 0, mag: 1, reserve: 2, pack: 1, vest: 3, loose: true, reload: 2.5, sight: 'reddot' },
};
/** Görsel omuz darbesi. Mermi sapması ve oyuncunun kontrol ettiği geri tepmeden bağımsız. */
export function recoilImpulse(weapon, streak) {
  const gun = WEAPONS[weapon];
  return gun.impulse * (gun.bloom ? 1 + Math.min(6, Math.max(0, streak - 1)) * .044 : 1);
}
export const START_GUN = 'm416';
export const SWAP = 0.6; // silah değiştirme (sn)
export const CHECK = { out: 0.45, in: 0.4 }; // V: şarjörü çıkarma ve geri takma (sn)
export const BLIND = 0.085; // kör ateşin dağılması (radyan)
export const ENEMY = {
  run: 3.9, rate: 0.11,
  missStart: [0.75, 1.1], // ilk merminin 25 m'deki sapması (m)
  settle: 0.86, // açıkta duran oyuncuya her atışta sapma bu oranla küçülür
  hide: [1.2, 2.8], // iki seri arasında siperde kalma (sn)
  burst: [3, 5], // açıktaki oyuncuya
  press: [5, 8], // siperdeki oyuncuya: vurmak için değil, siperi yemek için
  power: 0.6, // siper aşındırma; oyuncununki 1
  near: -14, // bu z'ye gelen artık bomba atar
};
export const ALLY = {
  hp: 1.5, rate: 0.13, spread: 0.055, // isabeti bilerek zayıf: işi oyuncu yapar
  damage: 0.6, burst: [3, 6], hide: [1.4, 3.2], ready: 0.5, run: 4.6,
  back: 2, // ölenin yerine en erken bu kadar dalga sonra yenisi gelir
};
// fx: efekt boyu · sound: audio.explosion · size: blastHits ölçeği · covers: [yarıçap, güç] · flash: kandela · burn: yangın süresi
export const BLASTS = {
  shell: { fx: 1.7, sound: 1, size: 1.9, covers: [1.7, 9], flash: 600, shake: 1, cause: 'Top mermisi siperini buldu.' },
  bomb: { fx: 0.8, sound: 0.4, size: 1.35, covers: [0.8, 3], flash: 250, shake: 0.7, cause: 'Dron tam üstündeydi.' },
  fpv: { fx: 0.8, sound: 0.4, size: 1.5, covers: [0.9, 4], flash: 250, shake: 0.7, cause: 'Kendi dronu yanında patladı.' },
  crash: { fx: 0.35, sound: 0.2, size: 0.5, covers: [0.3, 1], flash: 90, shake: 0.3, cause: 'Düşen dron üstüne geldi.' },
  grenade: { fx: 0.8, sound: 0.45, size: 1.25, covers: [0.8, 3], flash: 250, shake: 0.7, cause: 'El bombası ayağının dibindeydi.' },
  rocket: { fx: 1.1, sound: 0.6, size: 2.1, covers: [1.2, 6], flash: 350, shake: 0.6, cause: 'Kendi roketi çok yakındı.' },
  barrel: { fx: 1.3, sound: 0.7, size: 1.9, covers: [1.2, 5], flash: 420, shake: 0.8, burn: 14, cause: 'Yanındaki varil patladı.' },
  crate: { fx: 1.4, sound: 0.8, size: 2.2, covers: [1.3, 6], flash: 450, shake: 0.9, burn: 6, cause: 'Yanındaki mühimmat patladı.' },
  vehicle: { fx: 1.8, sound: 1, size: 2.6, covers: [1.6, 7], flash: 600, shake: 1, burn: 40, cause: 'Yanındaki araç patladı.' },
};
export const PROP_HP = { barrel: 2, crate: 4, vehicle: 9 };
// Serbest harita. Hızlar m/sn; hits: ölmeden önceki isabet, 360° ateş altında 3 çok az kalıyor.
export const FREE = { hits: 5, walk: 2.1, jog: 3.9, sprint: 5.4, aim: 2, crouch: 1.6, slide: 1.8, respawn: 3, drag: 1.1, help: 1.6 }; // drag: yaralı sürüklerken hız · help: yaralıya uzanma (m)
export const FUSE = 2; // yere düşen bombanın süresi (sn)

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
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
export function createBag(items, rnd = Math.random) {
  let bag = [];
  return () => {
    if (!bag.length) bag = [...items];
    return bag.splice(Math.floor(rnd() * bag.length), 1)[0];
  };
}
/** localStorage'daki en iyi dalga; bozuk veri 0 sayılır. */
export function parseBest(text) {
  const n = Number(text);
  return Number.isInteger(n) && n > 0 && n < 1000 ? n : 0;
}

export const TIMES = ['morning', 'noon', 'evening', 'night'], WEATHERS = ['dry', 'rain', 'storm', 'fog', 'gale', 'winter'];
/** Adres satırındaki zorlamalar; bilinmeyen değer yok sayılır. */
export function parseForce(search, maps) {
  const q = new URLSearchParams(search), one = (name, list) => (list.includes(q.get(name)) ? q.get(name) : null);
  return { map: one('map', maps), time: one('time', TIMES), weather: one('weather', WEATHERS), wave: parseBest(q.get('wave')) || 1 };
}

// ---- Mermi ----
/** Zemine giriş oranı (0..1) ya da 2. */
export function groundHit(from, to, groundY) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz)));
  const under = (t) => from.y + dy * t < groundY(from.x + dx * t, from.z + dz * t);
  for (let i = 1; i <= n; i++) {
    if (!under(i / n)) continue;
    let a = (i - 1) / n, b = i / n;
    for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (under(m)) b = m; else a = m; }
    return b;
  }
  return 2;
}

/** Yoldaki ilk şey: siper, hedef, prop, zemin ya da null. Vurulma yalnızca buradan çıkar; olasılık yoktur. */
export function trace(from, to, { covers, targets, props, groundY }) {
  const c = covers.raycast(from, to);
  let hit = c ? { kind: 'cover', t: c.t, cover: c.cover } : null;
  for (const target of targets) {
    const h = target.hitTest(from, to);
    if (h && (!hit || h.t < hit.t)) hit = { kind: 'target', t: h.t, target, part: h.part };
  }
  const p = props?.hitTest(from, to);
  if (p && (!hit || p.t < hit.t)) hit = { kind: 'prop', t: p.t, prop: p.prop };
  const g = groundHit(from, to, groundY);
  if (g <= 1 && (!hit || g < hit.t)) hit = { kind: 'ground', t: g };
  return hit;
}

/** Noktanın doğru parçasına uzaklığı: yakından geçen mermi. */
export function passDistance(from, to, x, y, z) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const t = clamp(((x - from.x) * dx + (y - from.y) * dy + (z - from.z) * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1);
  return Math.hypot(from.x + dx * t - x, from.y + dy * t - y, from.z + dz * t - z);
}

/** Düşmanın sapma yarıçapı (m). Hedef yeni göründüyse geniş başlar, her atışta daralır. */
export function aimError(prev, { fresh, distance, miss = 1, suppressed = 0, rnd = Math.random }) {
  if (fresh) return range(ENEMY.missStart, rnd) * miss * clamp(distance / 25, 0.6, 1.5) * (1 + suppressed);
  return prev * ENEMY.settle;
}

/** Düşmanın aldığı mermi. body: { hp, limbs }. state: 'alive' | 'crawl' | 'dead'; sever: aynı uzva üst üste isabet. */
export function wound(body, part, damage = 1, rnd = Math.random) {
  body.hp -= damage * (part === 'head' ? 9 : part === 'torso' ? 0.55 : 0.36);
  const limb = part !== 'head' && part !== 'torso';
  const n = limb ? (body.limbs[part] = (body.limbs[part] ?? 0) + 1) : 0;
  const sever = n >= 2 && rnd() < 0.5;
  const alive = body.hp > 0 && !(sever && part.startsWith('leg'));
  return { state: alive ? 'alive' : part !== 'head' && rnd() < 0.3 ? 'crawl' : 'dead', sever };
}

/** Patlamanın isabet sayısı (0..3). size metre ölçeğidir; aradaki sağlam siper bir isabet azaltır. */
export function blastHits(distance, size, shielded = false) {
  const d = distance / size, hits = d < 1.15 ? 3 : d < 2 ? 2 : d < 3 ? 1 : 0;
  return Math.max(0, hits - (shielded && d > 0.6 ? 1 : 0));
}

/** Yalnızca seri atan silahta; uzun seride ve sağanakta artar. streak: aralıksız atılan mermi. */
export function jamChance(streak, storm) {
  return (streak < 10 ? 0 : 0.0025 + (streak - 10) * 0.0005) * (storm ? 2.5 : 1);
}

/**
 * Koşulacak siper: o yönde ilk ayakta kalan; hepsi yıkıksa en yakını. Dostun tuttuğu atlanır.
 * spots x'e göre sıralı; dönüş sıra numarası ya da -1.
 */
export function nextCover(spots, index, way, integrity, taken = () => false) {
  let near = -1;
  for (let i = index + way; i >= 0 && i < spots.length; i += way) {
    if (taken(i)) continue;
    if (integrity(i) > 0.35) return i;
    if (near < 0) near = i;
  }
  return near;
}

/** Fırlatılan şeyin ilk hızı: `time` saniyede from'dan to'ya. */
export function lob(from, to, time, out) {
  out.x = (to.x - from.x) / time; out.z = (to.z - from.z) / time;
  out.y = (to.y - from.y) / time + 4.9 * time;
  return out;
}

// ---- İki silah ----
/**
 * Eldeki ve sırttaki silah; mermi ve nişangâh silahla birlikte taşınır. slots: [{ weapon, mag, reserve, optic } | null, ...]
 * magazines (serbest oyun): reserve yerine spares, yelekteki her şarjörün kendi mermisi, dolu olan önde. Yarımlar birleşmez, boşalan atılır.
 * Pompalı ve RPG'de yedek yine reserve'dür.
 */
export function createLoadout({ magazines = false } = {}) {
  const full = (weapon, n) => Array(n / WEAPONS[weapon].mag).fill(WEAPONS[weapon].mag);
  const fresh = (weapon) => {
    const { mag, reserve, sight, loose } = WEAPONS[weapon];
    return { weapon, mag, ...(magazines && !loose ? { spares: full(weapon, reserve) } : { reserve }), optic: sight };
  };
  const left = (s) => (s ? s.mag + (s.spares ? s.spares.reduce((a, b) => a + b, 0) : s.reserve) : 0);
  /** Yelek dolunca en boş şarjör dışarıda kalır. */
  const stow = (s, mags) => { s.spares = [...s.spares, ...mags].filter((n) => n > 0).sort((a, b) => b - a).slice(0, WEAPONS[s.weapon].vest); };
  const pack = (s, n) => {
    const { reserve, pack: more, vest } = WEAPONS[s.weapon];
    if (s.spares) stow(s, full(s.weapon, n)); else s.reserve = Math.min(s.reserve + n, magazines ? vest : reserve + more * 2);
  };
  const slots = [fresh(START_GUN), null];
  let held = 0;
  return {
    slots,
    get held() { return held; },
    get gun() { return slots[held]; },
    get back() { return slots[1 - held]; },
    /** Yalnızca iki yer arasında; sırt boşsa olmaz. */
    swap() { if (!slots[1 - held]) return false; held = 1 - held; return true; },
    /**
     * Yerden alma. state: { mag, reserve, optic } bırakılmış silahın hâli. Aynısı taşınıyorsa mermisi alınır, boş yer varsa oraya girer,
     * yoksa eldekiyle yer değiştirir. Dönüş: { how: 'ammo' | 'back' | 'hand', dropped }
     */
    take(weapon, state) {
      const got = { ...fresh(weapon), ...state, optic: WEAPONS[weapon].sight }, same = slots.find((s) => s?.weapon === weapon);
      if (same) { if (same.spares) stow(same, [got.mag, ...got.spares]); else pack(same, left(got)); return { how: 'ammo', dropped: null }; }
      if (!slots[1 - held]) { slots[1 - held] = got; return { how: 'back', dropped: null }; }
      const dropped = slots[held];
      slots[held] = got;
      return { how: 'hand', dropped };
    },
    get sight() { return slots[held].optic; },
    /** Mermi paketi iki silahı da doldurur. */
    refill() { for (const s of slots) if (s) pack(s, WEAPONS[s.weapon].pack); },
    left,
    /** Eldekinin yerine yenisi verilir (deneme paneli). */
    issue(weapon) { slots[held] = fresh(weapon); },
    /** Şarjör değişince silahta olacak mermi. */
    get next() { const s = slots[held]; return s.spares ? s.spares[0] ?? s.mag : Math.min(WEAPONS[s.weapon].mag, s.mag + s.reserve); },
    /** Yedekten şarjöre; spares varken en dolu yedek takılır, eldeki yeleğe döner. */
    load() {
      const s = slots[held];
      if (s.spares) { if (s.spares.length) { const old = s.mag; s.mag = s.spares.shift(); stow(s, [old]); } return; }
      const n = Math.min(WEAPONS[s.weapon].mag - s.mag, s.reserve);
      s.mag += n; s.reserve -= n;
    },
    get canLoad() { const s = slots[held]; return s.spares ? s.spares.length > 0 : s.reserve > 0 && s.mag < WEAPONS[s.weapon].mag; },
    /** Eldekinin bütün mermisi bitti ve ötekinde var */
    get spent() { return !left(slots[held]) && left(slots[1 - held]) > 0; },
  };
}

// ---- Dost birlik ----
/**
 * Dostun tutacağı siper: ayakta, boş, oyuncuya yakın; oyuncunun iki yanını birden kapatmaz,
 * başka dostun yanına da durmaz: yan yana iki dolu siper oyuncuyu üç aralık koşturur.
 * good(i): siper ayakta mı · taken(i): başka dost tutuyor mu. Dönüş -1 olabilir.
 */
export function pickPost(count, player, x, good, taken) {
  const free = (i) => i >= 0 && i < count && good(i) && !taken(i);
  let best = -1, cost = Infinity;
  for (let i = Math.max(0, player - 4); i <= Math.min(count - 1, player + 4); i++) {
    if (i === player || !free(i) || taken(i - 1) || taken(i + 1)) continue;
    if (Math.abs(i - player) === 1 && !free(2 * player - i)) continue;
    const c = Math.abs(i - x) + Math.abs(i - player) * 0.5;
    if (c < cost) { cost = c; best = i; }
  }
  return best;
}

/**
 * Düşmanın hedefi: oyuncuya kimse atmıyorsa çoğunlukla oyuncu, atan varsa dostlarla bölüşülür.
 * foes[0] oyuncudur. onPlayer: oyuncuyu hedefleyen düşman sayısı.
 */
export function pickFoe(foes, onPlayer, rnd = Math.random) {
  if (foes.length < 2 || rnd() < (onPlayer ? 0.3 : 0.75)) return foes[0];
  return foes[1 + Math.floor(rnd() * (foes.length - 1))];
}

// ---- Tempo ----
/**
 * Dalgaları, aradaki sessizliği ve oyalanana gelen topu verir.
 * update(dt, { cover, cleared }) → { type: 'wave', n } | { type: 'calm', n } | { type: 'drone' } | { type: 'shell', off } | null
 */
export function createDirector(first = 1) {
  let n = first, phase = 'calm', t = CALM - 0.5, stay = 0, cover = null, ranging = 0, sky = false;
  return {
    get wave() { return n; },
    get phase() { return phase; },
    update(dt, now) {
      t += dt;
      if (now.cover !== cover) { cover = now.cover; stay = 0; ranging = 0; }
      stay += dt;
      if (stay > CAMP) { // önce yanına, sonra üstüne
        stay = CAMP - 7;
        return { type: 'shell', off: ranging++ ? 0 : 6 };
      }
      if (phase === 'wave') {
        if (!(now.cleared && t > 2) && t < WAVE_LIMIT) return null;
        phase = 'calm'; t = 0; sky = !!waveAt(n).after;
        return { type: 'calm', n: n++ };
      }
      if (sky && t > 2) { sky = false; return { type: waveAt(n - 1).after, off: 0 }; }
      if (t < CALM) return null;
      phase = 'wave'; t = 0;
      return { type: 'wave', n };
    },
  };
}
