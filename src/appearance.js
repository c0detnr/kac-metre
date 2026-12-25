// İlk seçenek varsayılandır. Kayıtta sıra veya çevrilmiş metin yerine sabit kimlikler tutulur.
const toggle = { on: 'Takılı', off: 'Yok' };
const dirt = { light: 'Hafif', heavy: 'Yoğun', none: 'Yok' };
const camo = { forest: 'Orman', steppe: 'Bozkır', digital: 'Dijital', snow: 'Kar' };
export const sections = [
  ['Üniforma', {
    camo: ['Kamuflaj', camo],
    flag: ['Arma', { tr: 'Türkiye', ua: 'Ukrayna', ru: 'Rusya', de: 'Almanya', us: 'ABD' }],
  }],
  ['Yüz', {
    face: ['Yüz yapısı', { angular: 'Köşeli', narrow: 'İnce', wide: 'Geniş' }],
    skin: ['Ten rengi', { olive: 'Buğday', light: 'Açık', tan: 'Esmer', dark: 'Koyu' }],
    beard: ['Sakal', { short: 'Kirli sakal', full: 'Tam sakal', none: 'Tıraşlı' }],
    mask: ['Maske', { open: 'Yüz açık', hood: 'Balaklava', gaiter: 'Boyunluk' }],
    glasses: ['Balistik gözlük', { none: 'Yok', clear: 'Şeffaf', black: 'Siyah', yellow: 'Sarı' }],
  }],
  ['Kask', {
    helmet: ['Model', { fast: 'Yüksek kesim', patrol: 'Tam kesim', steel: 'Çelik' }],
    cover: ['Kaplama', { match: 'Üniformayla aynı', plain: 'Düz haki', ...camo }],
    accessory: ['Aksesuar', { mount: 'Gece görüş yuvası', lamp: 'Yan fener', none: 'Yok' }],
    headset: ['Kulaklık', toggle],
  }],
  ['Ekipman', {
    vest: ['Taktik yelek', { olive: 'Haki', sand: 'Kum', black: 'Siyah', off: 'Yok' }],
    pouches: ['Şarjör cepleri', { three: 'Üçlü', two: 'İkili', off: 'Yok' }],
    gloves: ['Eldiven', { black: 'Siyah', sand: 'Kum', off: 'Yok' }],
    knees: ['Dizlik', toggle], radio: ['Telsiz', toggle], pack: ['Operasyon çantası', toggle],
  }],
  ['İzler', {
    mud: ['Çamur', dirt], wet: ['Islaklık', { dry: 'Kuru', damp: 'Nemli', soaked: 'Sırılsıklam' }],
    wear: ['Aşınma', dirt], blood: ['Kan', { none: 'Yok', light: 'Hafif', heavy: 'Yoğun' }],
    bandage: ['Bandaj', { none: 'Yok', arm: 'Sol kol', leg: 'Sağ bacak', both: 'Kol ve bacak' }],
  }],
];
const fields = Object.assign({}, ...sections.map(([, group]) => group));
export function appearance(data) {
  return Object.fromEntries(Object.entries(fields).map(([id, [, options]]) => {
    const value = data?.[id];
    return [id, typeof value === 'string' && Object.hasOwn(options, value) ? value : Object.keys(options)[0]];
  }));
}

const key = 'km.soldier.1';
export function loadAppearance() {
  try { return appearance(JSON.parse(localStorage.getItem(key))); }
  catch { return appearance(); }
}
export function saveAppearance(data) {
  try { localStorage.setItem(key, JSON.stringify(appearance(data))); return true; }
  catch { return false; }
}
