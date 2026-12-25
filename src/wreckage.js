// Savaş izi: konvoy, patlamış tank, barikat, çöken cephe, kontrol noktası, ateş başı ve aralarındaki siperler.
// Yerleşim bütün şehir için bir kez, saf veriyle yapılır. Parçalar kendi payını çizer, sınırı aşan katı iki parçada da bulunur.
import * as THREE from 'three';
import { SIZE, HALF, cell, key } from './geography.js';
import { boxDistance, overlap, place } from './cityplan.js';
import { truckWreck } from './convoy.js';
import {
  ASH, BLACK, CONCRETE, EARTH, RUST, SOOT, STEEL, TIMBER, WHITE, Soup, bagGeometry, busWreck, carWreck, jit, mixed, mound, pick, pose, range, rnd, rubble, shade, tankWreck,
} from './ruins.js';

const LANE = 2.6; // m, her sokakta araç geçidi
const REACH = 8.2; // m, sokağın her noktasına en yakın siper
const NEAR = 8; // m, sorgu ızgarası

const slab = (w, d, h, material = 'metal') => ({ w, d, h, solids: [[0, 0, w/2, d/2, h, material]] });
const wreck = (w, d, h) => ({ ...slab(w, d, h), cover: true });
/** Kapladığı yer (w, d) ve katıları: [u, v, hw, hd, h, malzeme, ince mi]. cover: arkasına saklanılır. */
export const PIECES = {
  tank: wreck(6.4, 3.3, 1.75), hull: wreck(6.4, 3.3, 1.2), turret: wreck(2.9, 2.5, 1.1),
  truck: wreck(6.2, 2.1, 2.1), tipped: wreck(8.9, 2.6, 2.35),
  car: wreck(4.24, 1.72, 1.24), van: wreck(4.24, 1.72, 1.4), open: wreck(4.24, 1.72, 1.2), roof: wreck(4.24, 1.72, 1.1), crushed: wreck(4.24, 1.8, .9),
  barrier: { ...slab(2.5, .6, .95, 'concrete'), cover: true }, blocks: { ...slab(2.5, .62, 1.18, 'concrete'), cover: true },
  bags: { ...slab(2.6, .62, 1.12, 'sandbag'), cover: true }, junk: { ...slab(2.7, 1, 1.16, 'wood'), cover: true }, bin: wreck(1.9, 1.15, 1.24),
  heap: { ...slab(4, 2.1, 1.15, 'concrete'), cover: true }, slide: { ...slab(6, 2.8, 1.9, 'concrete'), cover: true },
  hedgehog: slab(.8, .8, 1.1), drum: slab(.6, .6, .88), crate: slab(1, .6, .84, 'wood'), barrel: slab(.6, .6, .9),
  booth: { w: 2.3, d: 2.1, solids: [[0,-1,1.15,.06,2.3,'metal'], [-1.1,0,.06,1.05,2.3,'metal'], [1.1,-.45,.06,.6,2.3,'metal']] },
  boom: { w: .5, d: .5, solids: [[0,0,.17,.17,1.1,'metal',true]] },
  // Meydan eşyası: yerini cityplan.js `furnish` söyler
  rails: { w: 8, d: 2.4, solids: [] }, wagon: wreck(8.8, 2.7, 3.3), tipcar: { ...slab(8.8, 3.1, 2.5), cover: true }, bus: wreck(8.9, 2.5, 2.9), tank_farm: wreck(6, 6, 6.6),
  statue: { ...slab(4.6, 4.6, 1.1, 'concrete'), cover: true }, crates: { ...slab(2.2, 1.7, 1.5, 'wood'), cover: true },
  canopy: { w: 9, d: 3.4, solids: [-3.8,0,3.8].map(u => [u,0,.13,.13,3.4,'metal',true]) },
  aid: { w: 4.6, d: 2.1, solids: [...[-1,1].flatMap(u => [-1,1].map(v => [u*2.2,v*.95,.06,.06,2.1,'wood',true])), [1.55,.45,.55,.3,.8,'wood']] },
};
const PROPS = new Set(['crate', 'barrel']);

const plans = new WeakMap();
/** Şehrin bütün enkazı. Saf: aynı şehir planı aynı sonucu verir. */
export function wreckPlan(city, seed) {
  if (!plans.has(city)) plans.set(city, layout(city, seed));
  return plans.get(city);
}

function layout(city, seed) {
  let state = seed ^ 0x5eed;
  const rand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (a, b) => a + (b-a)*rand(), side = () => rand()<.5 ? -1 : 1, any = list => list[Math.floor(rand()*list.length)];
  const items = [], scars = [], burns = [], scenes = [], streets = [], lanes = new Map(), sites = new Map();
  const slot = (i, j) => (i - Math.floor(city.x0/NEAR) + 8)*1024 + j - Math.floor(city.z0/NEAR) + 8;
  const bucket = (map, x, z, o) => { const id = slot(Math.floor(x/NEAR), Math.floor(z/NEAR)); if (!map.has(id)) map.set(id, []); map.get(id).push(o); };
  function around(map, x, z, r) {
    const out = [];
    for (let j=Math.floor((z-r)/NEAR); j<=Math.floor((z+r)/NEAR); j++) for (let i=Math.floor((x-r)/NEAR); i<=Math.floor((x+r)/NEAR); i++) {
      const own = map.get(slot(i,j)); if (own) out.push(...own);
    }
    return out;
  }
  const lane = p => { p.left = -p.w-.5; p.right = p.w+.5; p.cover = Infinity; bucket(lanes, p.x, p.z, p); };

  // --- Parçaların sokak noktaları yeniden bütün sokaklara dizilir. Kır yolu ve köprü bağlantıları da açık tutulacak şerittir.
  for (let j=cell(city.z0+1); j<=cell(city.z1-1); j++) for (let i=cell(city.x0+1); i<=cell(city.x1-1); i++) {
    const own = city.chunk(i,j);
    for (const p of own.stations) { const q = { ...p }; (streets[p.street] ??= [])[p.n] = q; lane(q); }
    for (const [line, w, street] of own.roads) if (street === undefined) line.forEach(([x,z],n) => {
      const [ax,az] = line[Math.max(0,n-1)], [bx,bz] = line[Math.min(line.length-1,n+1)], l = Math.hypot(bx-ax,bz-az) || 1;
      lane({ x, z, w, tx:(bx-ax)/l, tz:(bz-az)/l });
    });
    for (const o of own.poles) bucket(sites, o.x, o.z, { x:o.x, z:o.z, rot:0, w:.4, d:.4, doors:[] }); // direk enkazın içinden çıkmasın
    for (const s of own.stalls) bucket(sites, s.x, s.z, { ...s, w:4.6, d:4.6, doors:[] });
  }
  for (const s of city.sites) bucket(sites, s.x, s.z, { ...s, doors:[-1,1].flatMap(k => [.6,1.6,2.6].map(v => place(s, 0, k*(s.d/2+v)))) });

  /** Sığarsa parçayı ekler. Bina, kapı önü, başka enkaz ve araç geçidi boş kalır. */
  function put(kind, x, z, rot, { over = false, ...more } = {}) {
    const { w, d } = PIECES[kind], box = { kind, x, z, rot, w, d, ...more }, r = Math.hypot(w,d)/2;
    if (Math.abs(x-city.rx) < 31+r || x-r < city.x0+2 || x+r > city.x1-2 || z-r < city.z0+2 || z+r > city.z1-2) return null;
    if (boxDistance(box, city.start.x, city.start.z) < 4.5) return null;
    for (const s of around(sites, x, z, r+13)) if (overlap(box, s) || s.doors.some(([a,b]) => boxDistance(box,a,b) < .75)) return null;
    if (!over) for (const o of items) if (Math.abs(o.x-x)+Math.abs(o.z-z) < 14 && overlap(box, o)) return null;
    const rim = [], squeeze = [];
    for (let u=-w/2; u<=w/2+.01; u+=w/Math.ceil(w/.45)) for (const v of [-d/2,0,d/2]) rim.push(place(box, u, v));
    for (const p of around(lanes, x, z, r+7)) {
      if ((p.x-x)**2+(p.z-z)**2 > (r+7)**2) continue;
      let lo = Infinity, hi = -Infinity;
      for (const [a,b] of rim) {
        if (Math.abs((a-p.x)*p.tx + (b-p.z)*p.tz) > 3) continue; // karşılıklı iki engel arasında dönecek yer kalsın
        const off = (b-p.z)*p.tx - (a-p.x)*p.tz;
        lo = Math.min(lo, off); hi = Math.max(hi, off);
      }
      if (hi < p.left || lo > p.right) continue;
      if (lo < .5 && hi > -.5) return null;
      const left = hi<0 ? Math.max(p.left,hi) : p.left, right = lo>0 ? Math.min(p.right,lo) : p.right;
      if (right-left < LANE) return null;
      squeeze.push([p,left,right]);
    }
    for (const [p,left,right] of squeeze) { p.left = left; p.right = right; }
    if (PIECES[kind].cover) for (const p of around(lanes, x, z, r+REACH)) p.cover = Math.min(p.cover, boxDistance(box, p.x, p.z));
    items.push(box);
    return box;
  }
  /** Sokağın n. noktasından m metre ileride, eksenden off uzakta. turn, sokağa göre dönüştür. */
  function at(line, n, m = 0, off = 0) {
    const p = line[Math.max(0, Math.min(line.length-1, n+Math.round(m/2)))], rest = m-2*Math.round(m/2);
    return { x:p.x+p.tx*rest-p.tz*off, z:p.z+p.tz*rest+p.tx*off, rot:Math.atan2(-p.tz,p.tx), w:p.w };
  }
  const lay = (line, n, kind, m, off, turn = 0, more) => { const p = at(line,n,m,off); return put(kind, p.x, p.z, p.rot+turn, more); };
  const scar = (line, n, m, off, r) => {
    const { x, z } = at(line,n,m,off);
    if (!items.some(o => boxDistance(o,x,z) < r*.45)) scars.push({ x, z, r });
  };
  const burn = (o, size = 1, y = .6) => o && burns.push({ x:o.x, z:o.z, size, y });
  const { scenes: often, traces } = city.character;
  const far = (x, z, r, name) => name && often[name]===0 ? false : scenes.every(s => (name && s.name !== name) || Math.hypot(s.x-x, s.z-z) > r/(often[name] ?? 1));
  const tell = (name, p) => scenes.push({ name, x:p.x, z:p.z });
  // Başlangıca yakın sokak önce dağıtılır: oyuncu olayların çoğuyla ilk dakikada karşılaşır.
  const reach = line => Math.min(...line.map(p => Math.hypot(p.x-city.start.x, p.z-city.start.z)));
  const whole = streets.filter(Boolean).map(line => line.filter(Boolean)).map(line => [reach(line),line]).sort((a,b) => a[0]-b[0]).map(a => a[1]);
  const open = (x, z, r) => burns.every(b => Math.hypot(b.x-x, b.z-z) > r);

  for (const { kind, x, z, rot, ...more } of city.props) put(kind, x, z, rot, more);

  // --- 1. Köprüye varamadan pusuya düşen konvoy: öncü tank köprü ağzında vuruldu, arkası sıkışıp kaldı.
  function convoy(line, n) {
    const { w } = line[n], off = w-1.25;
    let s = side(), lead;
    for (const m of [30,30,27,27,33,33,24,24]) if (lead = lay(line,n,'tank',m,(s = -s)*(w-1.5),s*.13)) break;
    const second = lay(line,n,'truck',21,s*off,s*.1);
    if (!lead && !second) return false;
    burn(lead); burn(second, .8, 1);
    lay(line,n,'open',13.5,-s*(w-.9),-s*.32); // pusudan çıkmaya çalışan araç
    lay(line,n,'truck',7,s*(off+.1),-s*.06);
    for (const [kind,m,v,turn] of [['crate',2.6,off-.4,.5],['crate',16.4,off+.3,1.1],['crate',25.6,off+1.4,.2],['barrel',26,off-.5,0]]) lay(line,n,kind,m,s*v,turn);
    lay(line,n,'bags',19,-s*(w+.2),1.35,{ damage:true });
    scar(line,n,26,-s*1.3,1.9); scar(line,n,10,-s*1.1,1.4); scar(line,n,36,-s*(w-.6),2.1);
    tell('convoy', at(line,n,18));
    return true;
  }
  const avenue = whole.find(line => line.some(p => Math.hypot(p.x-city.start.x, p.z-city.start.z) < .1));
  if (often.convoy !== 0) convoy(avenue, avenue.findIndex(p => Math.hypot(p.x-city.start.x, p.z-city.start.z) < .1));
  for (const line of whole) if (often.convoy !== 0 && line.length>38 && line[0].w>3.4 && scenes.filter(s=>s.name==='convoy').length<3) for (let n=3; n<line.length-17; n+=5)
    if (far(line[n+8].x, line[n+8].z, 80) && convoy(line,n)) break;

  // --- 2. Kavşakta mühimmatı patlayan tank: kule öteye uçmuş, çevresi çukur.
  for (const line of whole) for (const end of [0, line.length-1]) {
    const p = line[end], way = end ? -1 : 1;
    if (!far(p.x,p.z,62) || !far(p.x,p.z,62,'tank') || scenes.filter(s=>s.name==='tank').length>5) continue;
    for (let k=0; k<14; k++) {
      const s = side(), m = way*between(4,11), hull = lay(line,end,'hull',m,s*(p.w-between(.6,1.4)),way>0 ? between(-.35,.35) : Math.PI+between(-.35,.35));
      if (!hull) continue;
      for (let i=0; i<24; i++) if (lay(line,end,'turret',m+between(-9,9),(i%2?s:-s)*between(p.w-.9,p.w+2),between(0,6))) break;
      if (open(hull.x,hull.z,70)) burn(hull, 1.1);
      scar(line,end,m+way*5,-s*1,2.3); scar(line,end,m-way*4.6,s*.8,1.7); scar(line,end,m,-s*(p.w-.7),1.5);
      tell('tank',hull);
      break;
    }
  }

  // --- 3. Barikat: devrik otobüs bir yanı, torba ve beton öteki yanı kapatır; aradan zikzakla geçilir.
  for (const line of whole) for (let n=6; n<line.length-6; n+=3) {
    const p = line[n], s = side();
    if (!far(p.x,p.z,40) || !far(p.x,p.z,78,'barricade')) continue;
    const bus = lay(line,n,'tipped',0,s*(p.w-.7),s*.27) ?? lay(line,n,'tipped',0,s*(p.w-.4),s*.12);
    if (!bus) continue;
    lay(line,n,'bags',7,-s*1.95,1.5,{ damage:true }); lay(line,n,'barrier',6.4,-s*(p.w+1.1),1.4);
    lay(line,n,'blocks',-7,-s*2,1.62); lay(line,n,'junk',-6.5,-s*(p.w+1.2),1.4);
    for (const [m,off] of [[10.5,s*.95],[11.2,s*2.5],[10.3,s*4.1],[-10.6,-s*1],[-11.3,-s*2.6]]) lay(line,n,'hedgehog',m,off,between(0,3));
    lay(line,n,'crate',9,-s*2.2,.4);
    const a = at(line,n,9.2,s*(p.w+1.4)), b = at(line,n,9.2,s*.8);
    items.push({ kind:'wire', x:(a.x+b.x)/2, z:(a.z+b.z)/2, rot:0, w:0, d:0, a:[a.x,a.z], b:[b.x,b.z] });
    tell('barricade',p);
  }

  // --- 4. Çöken cephe: moloz kaldırımdan sokağa akar, altında ezilmiş araba kalır.
  for (const s of city.sites.toSorted((a,b) => Math.hypot(a.x-city.start.x,a.z-city.start.z)-Math.hypot(b.x-city.start.x,b.z-city.start.z))) {
    if (s.w<18 || !far(s.x,s.z,30) || !far(s.x,s.z,56,'collapse')) continue;
    const k = side(), spot = (u,v) => { const [x,z] = place(s,k*u,s.d/2+v); return [x,z]; };
    const slide = put('slide', ...spot(6.1,1.5), s.rot);
    if (!slide) continue;
    const car = put('crushed', ...spot(5,3.5), s.rot+k*.3, { over:true });
    put('heap', ...spot(8.4,3.9), s.rot+k*.5, { over:true, h:1 });
    if (!car) put('heap', ...spot(4.6,3.3), s.rot-.2, { over:true, h:.95 });
    tell('collapse',slide);
  }

  // --- 5. Terk edilmiş kontrol noktası ve yanında yaralıların toplandığı ilk yardım köşesi.
  for (const line of whole) for (let n=5; n<line.length-7; n+=2) {
    const p = line[n], s = side();
    if (!far(p.x,p.z,30) || !far(p.x,p.z,95,'post')) continue;
    const booth = lay(line,n,'booth',0,s*(p.w+1.2),s>0?Math.PI:0);
    if (!booth) continue;
    if (!lay(line,n,'aid',7.5,s*(p.w+1.3),0) && !lay(line,n,'aid',-7.5,s*(p.w+1.3),0) && !lay(line,n,'aid',4,-s*(p.w+1.3),0)) { items.pop(); continue; }
    lay(line,n,'boom',0,s*(p.w-.35),0,{ side:s, span:p.w*2-1.4 });
    lay(line,n,'barrier',-3.6,s*1.9,1.5); lay(line,n,'barrier',3.4,-s*1.9,1.6); lay(line,n,'bags',-3.4,s*(p.w+1.4),1.5,{ damage:true });
    for (const [m,off] of [[-7,-s*1.1],[-7.6,-s*2.5],[9,-s*(p.w-.3)]]) lay(line,n,'hedgehog',m,off,between(0,3));
    lay(line,n,'crate',2.2,s*(p.w+.7),.3);
    tell('post',p);
  }

  // --- 6. Yanan araç, yanında ısınılan varil.
  for (const line of whole) for (let n=4; n<line.length-4; n+=3) {
    const p = line[n], s = side();
    if (!far(p.x,p.z,26) || !far(p.x,p.z,64,'fire') || !open(p.x,p.z,70)) continue;
    const car = lay(line,n,any(['car','van']),0,s*(p.w-.8),between(-.35,.35));
    if (!car) continue;
    burn(car, .85, .55);
    for (const [m,off] of [[6.2,p.w+.8],[-6.2,p.w+.8],[5.6,-p.w-.8]]) { const drum = lay(line,n,'drum',m,s*off); if (drum) { burn(drum,.42,.8); break; } }
    lay(line,n,'junk',4.3,-s*2,1.45); lay(line,n,'crate',7.4,s*(p.w+1.5),.7);
    tell('fire',p);
  }

  // --- Aradaki boşluklar: her siper küçük bir iz. Yan değiştirerek uzun görüş hattını keser.
  const TRACES = [
    (line,n,s,w) => lay(line,n,'bags',0,s*2,1.5+between(-.15,.15),{ damage:true }), // boşaltılmış ateş mevzii
    (line,n,s,w) => lay(line,n,'barrier',0,s*1.95,1.45) && (lay(line,n,'barrier',.8,s*4.6,1.7), true),
    (line,n,s,w) => lay(line,n,'junk',0,s*2.1,1.5+between(-.2,.2)), // sakinlerin yığdığı eşya
    (line,n,s,w) => lay(line,n,any(['open','car','van']),0,s*(w-1),s*between(.15,.5)), // kaçarken bırakılmış araba
    (line,n,s,w) => lay(line,n,'roof',0,s*(w-.8),between(.2,.7)) && (scar(line,n,4,s*(w-1.6),1.6), true), // yandaki patlamayla devrilmiş
    (line,n,s,w) => lay(line,n,'heap',0,s*2.7,1.4+between(-.3,.3),{ h:between(1.05,1.3) }) && (scar(line,n,3.4,s*2,1.7), true), // merminin savurduğu yığın
    (line,n,s,w) => lay(line,n,'blocks',0,s*2,1.55),
    (line,n,s,w) => lay(line,n,'bin',0,s*1.7,1.2+between(-.3,.3)) && (lay(line,n,'junk',.9,s*3.8,1.6), true),
  ];
  for (const line of whole) {
    let s = side(), last = -1;
    line.forEach((p,n) => {
      if (p.cover <= REACH) return;
      s = -s;
      for (let k=0; k<TRACES.length*2; k++) {
        const pickOne = k<4 ? any(traces) : k%TRACES.length;
        if (k<4 && pickOne===last) continue;
        if (TRACES[pickOne](line,n,k%2?-s:s,p.w)) { last = pickOne; break; }
      }
    });
  }

  // --- Parçalara dağıt. Bir parçada en çok iki siper eriyebilir; her biri ayrı çizim çağrısıdır.
  const chunks = new Map(), get = (i,j) => { const id = key(i,j); if (!chunks.has(id)) chunks.set(id, { items:[], solids:[], scars:[], burns:[] }); return chunks.get(id); };
  const soft = new Map();
  for (const o of items) {
    const id = key(cell(o.x),cell(o.z)), home = get(cell(o.x),cell(o.z));
    if (o.damage) { const n = soft.get(id) ?? 0; o.damage = n<2; soft.set(id,n+1); }
    home.items.push(o);
    if (o.damage || PROPS.has(o.kind) || o.kind==='wire') continue; // bunların katısını oyun kurar
    const y = city.surface(o.x,o.z).h;
    for (const [u,v,hw,hd,h,material,thin] of PIECES[o.kind].solids) {
      const [x,z] = place(o,u,v), c = Math.abs(Math.cos(o.rot)), n = Math.abs(Math.sin(o.rot)), a = hw*c+hd*n, b = hw*n+hd*c;
      const solid = { x, z, hw, hd, rot:o.rot, y0:y-.3, y1:y+(o.h ?? h), material, ...(thin && { thin }) };
      for (let j=cell(z-b-1); j<=cell(z+b+1); j++) for (let i=cell(x-a-1); i<=cell(x+a+1); i++) get(i,j).solids.push(solid);
    }
  }
  for (const s of scars) for (let j=cell(s.z-s.r-2); j<=cell(s.z+s.r+2); j++) for (let i=cell(s.x-s.r-2); i<=cell(s.x+s.r+2); i++) get(i,j).scars.push(s);
  for (const b of burns) get(cell(b.x),cell(b.z)).burns.push(b);
  return { items, scars, burns, scenes, streets:whole, chunk:(i,j) => chunks.get(key(i,j)) ?? { items:[], solids:[], scars:[], burns:[] } };
}

// --- çizim ---
const CLOTH = [.105,.1,.082,.03], CRATE = [.1,.088,.055,.08], WASH = [.2,.195,.175,.05];
/** Ortak modeller bir kez kurulur, parçaların ağına kopyalanır. near: yalnız yakında çizilen ayrıntı. */
export function wreckKit() {
  const main = {}, near = {}, soup = () => new Soup(), geo = s => s.geometry(), color = null;
  const bag = bagGeometry(); bag.deleteAttribute('color');
  main.tank = tankWreck(.55);
  {
    const s = soup().add(tankWreck(.25,false), pose(0,0,0), color); // paletin iç yüzü ve karın sacı
    for (const v of [-1.28,1.28]) s.box(5.5,.62,.2,SOOT,-.1,.44,v);
    main.hull = geo(s.box(4.6,.3,1.9,SOOT,-.1,.42,0));
  }
  {
    // Ters dönmüş kule, namlusu yere saplı
    const s = soup(), green = [.042,.045,.032,.4];
    s.add(new THREE.CylinderGeometry(1.25,.85,.62,9).scale(1.15,1,1), pose(0,.52,0,.3,.4,.16), green);
    s.rod(.78, .16, SOOT, 9, .02,.86,.02, .3,.4,.16); s.rod(.075, 3.6, SOOT, 7, 2,.36,.35, 0,-.2,Math.PI/2-.1);
    s.box(.6,.06,.5,RUST,-1.3,.05,.9,0,.6); s.box(.42,.08,.3,SOOT,.6,.05,-1.3,0,1.2);
    main.turret = geo(s);
  }
  {
    const s = soup().add(truckWreck(.12), pose(0,-.27,0), color).box(4.8,.34,.8,SOOT,-.1,.36,0); // lastiği yanmış, şasisi çökmüş
    for (const u of [2.1,-1.2,-2.3]) s.box(.14,.14,1.9,RUST,u,.2,0);
    main.truck = geo(s.box(1.3,.42,1.3,SOOT,2.2,.5,0));
  }
  main.tipped = geo(soup().add(busWreck(), pose(0,0,0), color).box(.06,1.9,2.3,SOOT,4.3,1.5,0).box(8.5,1.15,.04,BLACK,0,1.8,-1.14)); // karanlık iç, kapalı burun
  main.crushed = carWreck(false).scale(1,.72,1.05);
  {
    // Kapıları açık bırakılmış araba, yola saçılmış bavul
    const s = soup(), paint = [.07,.075,.08,.5];
    s.add(carWreck(false), pose(0,0,0), color);
    for (const k of [-1,1]) { s.box(.9,.5,.05,paint,.55,.52,k*1.22,0,k*-.95); s.box(.05,.36,.05,paint,.32,.92,k*1.45); }
    s.box(.62,.04,1.4,paint,-1.75,1.05,0,0,0,-1);
    main.open = geo(s);
    const f = soup();
    for (const [x,z,r,tone] of [[-2.7,.3,.4,[.085,.045,.025,.35]],[-3.1,-.6,1.2,[.05,.06,.08,.1]],[.4,1.9,2,TIMBER]]) f.box(.68,.2,.44,tone,x,.1,z,0,r).box(.6,.03,.42,WASH,x+.4,.02,z+.2,0,r+.5);
    near.open = geo(f);
  }
  {
    const s = soup(), shape = new THREE.Shape([[-.3,0],[-.3,.1],[-.15,.32],[-.09,.92],[.09,.92],[.15,.32],[.3,.1],[.3,0]].map(([x,y]) => new THREE.Vector2(x,y)));
    s.add(new THREE.ExtrudeGeometry(shape,{depth:2.45,bevelEnabled:false}).translate(0,0,-1.225).rotateY(Math.PI/2), pose(0,0,0), shade(CONCRETE,.78));
    for (const k of [-1,0,1]) s.box(.34,.13,.03,k?[.12,.04,.03,.1]:WHITE,k*.75,.66,.125,.14).box(.34,.13,.03,k?[.12,.04,.03,.1]:WHITE,k*.75,.66,-.125,-.14);
    main.barrier = geo(s);
  }
  main.blocks = geo(soup().box(2.4,.56,.58,shade(CONCRETE,.7),0,.28,0,0,.02).box(1.5,.56,.56,shade(CONCRETE,.58),-.35,.87,.02,0,-.07)
    .box(.05,.16,.3,RUST,.5,.6,0));
  {
    // Uzakta düz gövde, yakında tek tek torbalar
    main.bags = geo(soup().box(2.3,.98,.36,[.105,.098,.073,.02],0,.47,0));
    const s = soup();
    for (let row=0; row<4; row++) for (let n=0; n<4-row%2; n++)
      s.add(bag, pose((n-(3-row%2)/2)*.64+jit(.03),.14+row*.265,jit(.035),0,jit(.12),jit(.05)).scale(new THREE.Vector3(.72,.33,.56)), shade([.13,.122,.092,.02],range(.62,1.05)));
    near.bags = geo(s);
  }
  {
    // Kapı, dolap, masa ve lastikten yığma barikat
    const s = soup();
    s.box(1.5,.95,.5,TIMBER,-.45,.47,0,0,.1).box(2,.07,.82,shade(TIMBER,1.5),.35,.72,.36,.95,.08,.06).box(1.9,.06,.8,[.11,.12,.1,.1],-.1,.6,-.4,-1.05,-.12)
      .box(.9,.7,.7,shade(TIMBER,.7),.85,.35,0,0,-.2).box(1.1,.08,.7,shade(TIMBER,1.3),.7,1.02,0,.1,.3,.13);
    for (const [x,z] of [[.4,.2],[.4,-.2],[1.1,.24],[1.1,-.24]]) s.box(.05,.55,.05,TIMBER,x,1.28,z,.1,.3,.13);
    s.box(1.8,.17,.7,[.1,.09,.085,0],-.55,1.05,0,.07,.05,.05);
    main.junk = geo(s);
  }
  main.bin = geo(soup().box(1.8,1,1.08,[.036,.055,.043,.45],0,.62,0).box(1.86,.07,1.14,SOOT,.05,1.2,-.06,-.12).box(1.4,.05,.05,STEEL,0,.95,.57).box(.12,.12,1,BLACK,-.7,.06,0).box(.12,.12,1,BLACK,.7,.06,0));
  {
    const s = soup();
    for (let a=0; a<3; a++) s.box(.13,1.72,.13,shade(RUST,.6),0,.55,0,.86,a*2.1);
    main.hedgehog = geo(s);
  }
  {
    // Ray, vagon, tank, peron sundurması, kaidesinde yarısı kalmış anıt, sandık yığını
    const r = soup();
    for (const v of [-.76,.76]) r.box(8.02,.14,.11,STEEL,0,.12,v);
    for (let u=-3.6; u<4; u+=.8) r.box(.24,.1,2.4,TIMBER,u,.03,0);
    main.rails = geo(r);
    const w = soup(), skin = [.1,.052,.036,.3], rib = shade(STEEL,.45);
    w.box(8.6,2.35,2.5,skin,0,2.1,0).box(8.8,.16,2.7,SOOT,0,3.32,0).box(8.7,.2,2.2,SOOT,0,.85,0);
    for (let u=-4; u<=4; u+=1) for (const v of [-1.28,1.28]) if (Math.abs(u)>.6) w.box(.1,2.35,.08,rib,u,2.1,v);
    for (const v of [-1.3,1.3]) w.box(1.7,2.1,.05,v>0?BLACK:shade(RUST,.7),0,2.05,v);
    for (const u of [-2.9,2.9]) { w.box(2.3,.4,1.7,SOOT,u,.6,0); for (const a of [-.75,.75]) for (const v of [-.8,.8]) w.add(new THREE.CylinderGeometry(.42,.42,.14,9), pose(u+a,.45,v,Math.PI/2), BLACK); }
    main.wagon = geo(w);
    main.tipcar = geo(soup().add(main.wagon, pose(0,1.25,1.7,-Math.PI/2+.12), color));
    const t = soup(), paint = [.13,.13,.12,.35];
    t.add(new THREE.CylinderGeometry(2.8,2.8,6,16,1,true), pose(0,3,0), paint).add(new THREE.ConeGeometry(2.85,.6,16,1,true), pose(0,6.3,0), shade(paint,.7));
    for (const y of [.2,2.1,4,5.9]) t.add(new THREE.CylinderGeometry(2.85,2.85,.12,16,1,true), pose(0,y,0), RUST);
    for (let n=0; n<5; n++) t.box(1.15,1.2,.05,shade(SOOT,1.2),2.78*Math.sin(n*.42),3.2+.5*Math.sin(n*2.2),2.78*Math.cos(n*.42),0,n*.42); // yanık leke
    for (const v of [-.25,.25]) t.box(.05,6.2,.05,STEEL,2.95,3.1,v);
    for (let y=.4; y<6; y+=.45) t.box(.04,.04,.5,STEEL,2.95,y,0);
    main.tank_farm = geo(t);
    const c = soup();
    for (const u of [-3.8,0,3.8]) c.box(.2,3.4,.2,STEEL,u,1.7,0).box(.12,.12,3,STEEL,u,3.3,0);
    main.canopy = geo(c.box(5.2,.1,3.5,shade(RUST,.8),-1.9,3.45,0,.05).box(3.4,.1,3.4,shade(STEEL,.5),2.6,3.1,.2,.2,0,-.16));
    const m = soup(), bronze = [.05,.068,.058,.45];
    m.box(4.6,.35,4.6,shade(CONCRETE,.8),0,.17,0).box(3.5,.4,3.5,CONCRETE,0,.5,0).box(1.9,2.6,1.9,shade(ASH,.9),0,1.9,0).box(2.2,.22,2.2,CONCRETE,0,3.25,0);
    for (const u of [-.27,.27]) m.box(.32,1.35,.4,bronze,u,4,0,u*.4); // gövdesi kopmuş asker
    m.box(.95,.5,.6,bronze,0,4.8,0,.1,0,.12).box(.75,1.5,.55,bronze,2.9,.3,1.6,1.45,.5,.2).add(new THREE.IcosahedronGeometry(.27,1), pose(3.7,.25,2.3), bronze);
    main.statue = geo(m);
    const b = soup(), coat = [.13,.115,.075,.4];
    b.box(8.7,.95,2.4,coat,0,1,0).box(8.72,.16,2.44,[.1,.035,.026,.4],0,1.25,0).box(8.7,.42,2.4,coat,0,2.6,0).box(8.5,.95,2.2,BLACK,0,2,0);
    for (let u=-4.3; u<4.4; u+=1.43) for (const v of [-1.17,1.17]) b.box(.16,1,.09,coat,u,2,v);
    for (const u of [2.8,-2.6]) for (const v of [-1.1,1.1]) b.add(new THREE.CylinderGeometry(.47,.47,.28,10), pose(u,.45,v,Math.PI/2), BLACK);
    main.bus = geo(b.box(1.1,1.9,.06,shade(coat,.5),3.4,1.5,1.22,0,.35).box(1.6,.32,.9,CRATE,-1,2.98,.2).box(1.1,.3,.7,shade(TIMBER,1.4),1.3,2.96,-.3)); // tavanda bavullar
    const x = soup();
    for (const [u,y,v,k,a] of [[-.55,.4,0,.8,.05],[.5,.4,.1,.8,-.08],[-.1,1.15,0,.7,.3]]) { x.box(k*1.25,k,k*1.25,CRATE,u,y,v,0,a); for (const e of [-.3,.3]) x.box(k*1.3,.07,k*1.3,shade(CRATE,.6),u,y+e*k,v,0,a); }
    main.crates = geo(x);
  }
  main.drum = geo(soup().add(new THREE.CylinderGeometry(.3,.3,.86,10,1,true), pose(0,.43,0), RUST).add(new THREE.CircleGeometry(.29,10).rotateX(-Math.PI/2), pose(0,.7,0), [.02,.018,.017,1.6]));
  {
    // Sac kulübe, içeride tabure
    const s = soup(), tin = [.085,.115,.12,.35];
    s.box(2.3,2.3,.05,tin,0,1.15,-1).box(.05,2.3,2.1,tin,-1.1,1.15,0).box(.05,2.3,1.2,tin,1.1,1.15,-.45).box(2.3,.3,.05,tin,0,2.15,1).box(2.7,.09,2.6,RUST,0,2.36,0,.05,0,.04);
    s.box(.9,.05,.4,TIMBER,-.55,1,-.75).box(.36,.42,.36,TIMBER,.3,.21,-.3).box(.7,.5,.03,[.022,.026,.028,.8],.1,1.55,-.965);
    main.booth = geo(s);
  }
  {
    // Çökük branda, iki sedye, serum askısı
    const s = soup();
    for (const u of [-2.2,2.2]) for (const v of [-.95,.95]) s.box(.08,v<0?2.1:1.75,.08,TIMBER,u,v<0?1.05:.87,v);
    s.box(4.7,.05,2.2,CLOTH,0,1.95,0,.18,0,.015).box(4.7,.42,.04,CLOTH,0,1.56,1.09,.08);
    s.box(1.1,.06,.6,TIMBER,1.55,.77,.45).box(.95,.7,.5,TIMBER,1.55,.38,.45);
    main.aid = geo(s);
    const f = soup();
    for (const [u,v,r] of [[-1.3,-.25,.05],[.2,-.2,-.09]]) {
      const c = Math.cos(r), n = Math.sin(r), stick = (a,b,w,h,d,y,tone) => f.box(w,h,d,tone,u+a*c+b*n,y,v-a*n+b*c,0,Math.PI/2+r);
      stick(-.27,0,1.7,.045,.045,.2,TIMBER); stick(.27,0,1.7,.045,.045,.2,TIMBER); stick(0,0,1.5,.03,.5,.21,CLOTH);
      stick(0,.1,1,.09,.46,.26,[.09,.085,.08,0]); stick(0,-.62,.3,.09,.4,.27,WASH);
    }
    f.box(.03,1.7,.03,STEEL,-.55,.85,-.65).box(.3,.03,.03,STEEL,-.55,1.68,-.65).box(.12,.22,.04,WASH,-.44,1.52,-.65);
    f.box(.42,.26,.3,[.05,.08,.065,.1],1.35,.93,.45,0,.3).box(.16,.05,.012,WASH,1.35,.95,.61,0,.3).box(.05,.16,.012,WASH,1.35,.95,.612,0,.3);
    for (let n=0; n<7; n++) f.box(range(.12,.35),.025,range(.1,.24),pick([WASH,WASH,[.13,.035,.03,0]]),jit(2),.02,range(.2,1.3),0,jit(3)); // sargı artıkları
    near.aid = geo(f);
  }
  return { main, near, box: new THREE.BoxGeometry() };
}

/** Parçanın payını çizer, katı, siper ve eşyalarını t'ye ekler. */
export function buildWreckage(t, palette, { main, fine, smoke, flames, stains, wires }) {
  const { wreckage: own, x: cx, z: cz } = t, kit = palette.wreck, size = new THREE.Vector3();
  const models = { ...kit.main, car:palette.cars[0], van:palette.cars[1], roof:palette.cars[0] };
  const high = (x, z) => Math.abs(x-cx)<HALF && Math.abs(z-cz)<HALF ? t.land.groundY(x,z) : t.surface(x,z).h;
  const ground = (x, z) => high(x+cx, z+cz);
  const stain = (o, w, d) => stains.push(pose(o.x-cx, high(o.x,o.z)+.05, o.z-cz, -Math.PI/2, o.rot).scale(size.set(w,d,1)));
  t.solids.push(...own.solids);
  for (const o of own.items) {
    const y = t.surface(o.x,o.z).h, x = o.x-cx, z = o.z-cz, { kind, rot } = o;
    const box = (w,h,d,color,u,up,v,rx=0,ry=0,rz=0,soup=main) => { const [a,b] = place(o,u,v); soup.add(kit.box, pose(a-cx,y+up,b-cz,rx,rot+ry,rz).scale(size.set(w,h,d)), color); };
    if (PROPS.has(kind)) { t.props.push({ type:kind, x:o.x, z:o.z, rot }); continue; }
    if (kind==='wire') { coil(wires, ground, [o.a[0]-cx,o.a[1]-cz], [o.b[0]-cx,o.b[1]-cz], .38); continue; }
    if (o.damage) { t.covers.push({ x:o.x, z:o.z, w:2.4, h:1.16, rot, material:'sandbag' }); continue; }
    const litter = (count, big = .36, r = 1.4) => rubble(fine, ground, x, z, o.w/2+r, o.d/2+r, rot, count, big);
    if (kind==='heap' || kind==='slide') {
      const h = o.h ?? PIECES[kind].h, big = kind==='slide';
      mound(main, fine, null, ground, x, z, o.w/2.25, o.d/2.25, rot, h, { chunks:big?18:9, big:big?1:.75, tone:big?undefined:mixed(CONCRETE,EARTH,.62) });
      litter(big?28:12, .45, big?2.6:1.5);
      if (big) { // yere serilmiş döşeme ve filizlenen demir
        box(2.7,.19,1.7,shade(CONCRETE,.72),-1,1.55,.5,.5,.2,.12); box(2.1,.18,1.5,shade(CONCRETE,.62),1.6,1.25,.9,.72,-.35,-.14); box(1.5,.17,1.2,shade(CONCRETE,.8),.4,.5,2,.3,.6,.1);
        for (let n=0; n<9; n++) box(.03,range(.5,1.2),.03,RUST,jit(2.4),range(1.4,1.9),jit(.7),jit(.8),0,jit(.8),fine);
      }
      continue;
    }
    if (kind==='boom') { // kalkık kalmış kol, yolun üstünü kapatmaz
      box(.34,1.1,.34,shade(STEEL,.8),0,.55,0);
      const len = Math.min(4.6,o.span*.6), up = 1.02, c = Math.cos(up)*len/6, n = Math.sin(up)*len/6;
      for (let k=0; k<6; k++) box(.07,.11,len/6,k%2?WHITE:[.13,.035,.03,.1],0,1.05+(k+.5)*n,-o.side*(k+.5)*c,o.side*up);
      continue;
    }
    const lift = kind==='roof' ? 1.12 : kind==='tipped' ? 1.2 : kind==='crushed' ? -.1 : 0;
    main.add(models[kind], pose(x, y+lift, z, kind==='roof' ? Math.PI : kind==='tipped' ? Math.PI/2 : 0, rot, kind==='crushed' ? .05 : 0));
    if (kit.near[kind]) fine.add(kit.near[kind], pose(x,y,z,0,rot));
    if (o.w > 4 && !['aid','rails','canopy','bus'].includes(kind)) { litter(8); if (kind==='hull' || kind==='tank' || kind==='truck' || kind==='roof') stain(o, o.w*1.5, o.d*2.2); }
    if (kind==='hull') litter(14,.55,4.5);
    if (kind==='turret') stain(o,4,3.4);
    if (kind==='bags' || kind==='barrier' || kind==='blocks' || kind==='junk') litter(5,.26,.7);
  }
  for (const s of own.scars) if (cell(s.x)===t.i && cell(s.z)===t.j) // çukurun çevresine savrulan toprak ve asfalt
    rubble(fine, ground, s.x-cx, s.z-cz, s.r*1.7, s.r*1.7, 0, 9, .45, [EARTH,EARTH,ASH,shade(ASH,.5)]);
  for (const { x, z, size:k, y:up } of own.burns) {
    const y = t.surface(x,z).h;
    t.fires.push({ x, y:y+up+.25, z });
    smoke.push([x, y+up+.3, z, 3.7*k, 13*k, .63]);
    for (let n=0; n<(k<.5?2:4); n++) flames.push([x+jit(.85*k), y+up, z+jit(.6*k), .9*k, range(1.05,2.1)*k, .88]);
  }
}
/** Dikenli tel helezonu ve kazıkları. */
function coil(wires, ground, [ax,az], [bx,bz], radius) {
  const len = Math.hypot(bx-ax,bz-az), dx = (bx-ax)/len, dz = (bz-az)/len;
  let last;
  for (let a=0; a*.085<len; a+=Math.PI/4) {
    const s = a*.085+Math.cos(a)*.18, r = radius*(.88+.14*Math.sin(a*.23)), off = Math.cos(a)*r, x = ax+dx*s, z = az+dz*s;
    const p = [x-dz*off, ground(x,z)+radius*.85+Math.sin(a)*r, z+dx*off];
    if (last) wires.push(...last,...p);
    last = p;
  }
  for (let s=0; s<len; s+=2.2) { const x = ax+dx*s, z = az+dz*s, y = ground(x,z), l = jit(.12); wires.push(x,y,z, x+l,y+.95,z, x+.03,y,z, x+l+.03,y+.95,z); }
}
