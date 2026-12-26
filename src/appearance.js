// İlk seçenek varsayılandır. Kayıtta sıra veya çevrilmiş metin yerine sabit kimlikler tutulur.
const toggle = { on: 'On', off: 'None' };
const dirt = { light: 'Light', heavy: 'Heavy', none: 'None' };
const camo = { forest: 'Woodland', steppe: 'Steppe', digital: 'Digital', snow: 'Snow' };
export const sections = [
  ['Uniform', {
    camo: ['Camouflage', camo],
    flag: ['Patch', { tr: 'Türkiye', ua: 'Ukraine', ru: 'Russia', de: 'Germany', us: 'USA' }],
  }],
  ['Face', {
    face: ['Face shape', { angular: 'Angular', narrow: 'Narrow', wide: 'Wide' }],
    skin: ['Skin tone', { olive: 'Olive', light: 'Light', tan: 'Tan', dark: 'Dark' }],
    beard: ['Beard', { short: 'Stubble', full: 'Full beard', none: 'Clean shaven' }],
    mask: ['Mask', { open: 'No mask', hood: 'Balaclava', gaiter: 'Neck gaiter' }],
    glasses: ['Ballistic glasses', { none: 'None', clear: 'Clear', black: 'Black', yellow: 'Yellow' }],
  }],
  ['Helmet', {
    helmet: ['Model', { fast: 'High cut', patrol: 'Full cut', steel: 'Steel' }],
    cover: ['Cover', { match: 'Match uniform', plain: 'Plain olive', ...camo }],
    accessory: ['Accessory', { mount: 'Night vision mount', lamp: 'Side lamp', none: 'None' }],
    headset: ['Headset', toggle],
  }],
  ['Gear', {
    vest: ['Tactical vest', { olive: 'Olive', sand: 'Sand', black: 'Black', off: 'None' }],
    pouches: ['Magazine pouches', { three: 'Triple', two: 'Double', off: 'None' }],
    gloves: ['Gloves', { black: 'Black', sand: 'Sand', off: 'None' }],
    knees: ['Knee pads', toggle], radio: ['Radio', toggle], pack: ['Field pack', toggle],
  }],
  ['Wear', {
    mud: ['Mud', dirt], wet: ['Wetness', { dry: 'Dry', damp: 'Damp', soaked: 'Soaked' }],
    wear: ['Scuffs', dirt], blood: ['Blood', { none: 'None', light: 'Light', heavy: 'Heavy' }],
    bandage: ['Bandage', { none: 'None', arm: 'Left arm', leg: 'Right leg', both: 'Arm and leg' }],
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
