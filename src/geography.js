import { characters, cityPlan, deckY } from './cityplan.js';
// Metre cinsinden dünya planı. Komşuyu üretmeden de yol, kıyı ve yer kotu sorgulanabilir.
export const SIZE = 64, HALF = SIZE / 2;
export const DECK = .16; // kır köprüsünün tabliyesi
/** Kentteki nehir: su kıyısının eksene uzaklığı, rıhtım kotu, taş kaplamanın eni, basamakların suya uzanışı. */
export const QUAY = 19, LIP = 1.15, COPING = 3, STEPS = 4.6;
const CREEK = 6.6; // kırdaki yarı genişlik
const SPANS = { great:[44,10.4], broken:[44,8], foot:[44,2.6], bridge:[20,7], ford:[20,6] };
const NAMES = { great:'Büyük köprü', broken:'Çökmüş köprü', foot:'Yaya köprüsü', bridge:'Köprü', ford:'Sığlık' };
export const cell = x => Math.floor((x + HALF) / SIZE);
export const key = (i, j) => i + ',' + j;
const mod = (a, n) => (a % n + n) % n;
export const mix = (a, b, t) => a + (b - a) * t;
export function ease(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Sis, gök ışığı, rüzgâr, metal yankısı, ufkun RGB çarpanları, uçuşan kül ve kâğıt, fabrika uğultusu. Şehirde karakterin `air` satırı geçerli.
export const zones = {
  city: ['Şehir merkezi', 1.17, .87, .48, .87, .99, .94, .89, .3, .6],
  river: ['Taşkın ovası', 1.45, .94, .8, .2, .83, 1.08, 1.15],
  town: ['Banliyö', 1, .97, .62, .45, 1.06, 1, .92],
  station: ['Tren istasyonu', 1.09, .93, .9, 1, .91, .98, 1.12],
  works: ['Sanayi kuşağı', 1.25, .88, .74, .9, 1.19, .95, .79, 0, 0, 1],
  pine: ['Yanmış çamlık', 1.28, .74, .44, 0, 1.08, .98, .87, 1],
  farm: ['Çiftlik', .85, 1.09, 1.55, .04, 1.1, 1.07, .84],
  trench: ['Siper hattı', 1.14, .91, 1.12, .12, .95, .99, .94],
};

export function geography(seed) {
  function hash(i, j, salt = 0) {
    let h = seed ^ Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77) ^ Math.imul(salt, 0xc2b2ae3d);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, z, s, salt) {
    const i = Math.floor(x / s), j = Math.floor(z / s), u = ease(0, 1, x / s - i), v = ease(0, 1, z / s - j);
    return mix(mix(hash(i,j,salt), hash(i+1,j,salt), u), mix(hash(i,j+1,salt), hash(i+1,j+1,salt), u), v);
  }
  // 12 parçalık (768 m) her bölgede bir nehir, bir demir yolu ve nehrin iki yakasına kurulu 320 m'lik bir kent var.
  const LAP = 12;
  const band = i => Math.floor((i+5)/LAP);
  const riverColumn = i => band(i)*LAP + (band(i)===0 || hash(band(i),0,21) < .5 ? 1 : 2);
  const rail = i => mod(i,LAP) === 7;
  // İlk oturum daima (0,0) bölgesinin kentinde, köprünün yakınında açılır.
  const regions = new Map();
  // Karakterler tohumla karılır. Komşu sekiz bölgenin sırası bu katsayılarla hep farklıdır; (0,0) yoğun merkezdir.
  const cast = ['center', ...Object.keys(characters).slice(1).map((name,n) => [hash(n,0,77),name]).sort((a,b) => a[0]-b[0]).map(a => a[1])];
  let last;
  function region(i,j) {
    const b = band(i), row = Math.floor((j+6)/LAP);
    if (last?.b === b && last.row === row) return last;
    const id = key(b,row);
    if (regions.has(id)) return last = regions.get(id);
    const hub = row*LAP + (b || row ? (Math.floor(hash(b,row,44)*3)-1)*2 : 0), river = riverColumn(i);
    const sides = ['town','works','trench','pine','farm'].map((name,n) => [hash(b,row,50+n),name]).sort((a,b) => a[0]-b[0]).map(a => a[1]);
    const c = { b, row, i0:river-2, i1:river+2, j0:hub-2, j1:hub+2, river, hub, sides, seed:hash(b,row,49)*4294967296|0 };
    c.character = cast[mod(b+3*row,cast.length)];
    // Kentte üç geçit: bulvarda büyük köprü, bir uçta çökmüş köprü, öteki yanda yaya köprüsü.
    const turn = hash(b,row,60) < .5 ? -1 : 1;
    c.crossings = { [hub]:'great', [hub+2*turn]:'broken', [hub-turn]:'foot' };
    if (regions.size > 64) regions.clear();
    regions.set(id,c);
    return last = c;
  }
  function urban(i,j) {
    const c = region(i,j);
    return i>=c.i0 && i<=c.i1 && j>=c.j0 && j<=c.j1 ? c : null;
  }
  const cities = new Map();
  function cityOf(c) {
    const id = key(c.i0,c.j0);
    if (!cities.has(id)) {
      if (cities.size > 5) cities.delete(cities.keys().next().value);
      cities.set(id, cityPlan(c, { noise, level, carve, roadX, roadZ }));
    }
    return cities.get(id);
  }
  // Tek numaralı yollar yalnız sığlığa iner ve iki kuzey yoluna bağlanır.
  const east = (i,j) => { const k = Math.floor(riverColumn(i)/3)*3; return j%2===0 || (i>=k && i<=k+3); };
  const north = i => i%3===0;
  /** 0 kırdaki dere, 1 iki rıhtım arasındaki geniş nehir. */
  const widen = (i, z) => {
    const c = region(i,cell(z));
    return ease(4, 20, Math.min(z-c.j0*SIZE+HALF, c.j1*SIZE+HALF-z));
  };
  const riverHalf = (i, z) => mix(CREEK, QUAY, widen(i,z));
  const riverX = (i, z) => {
    const j = Math.floor(z / SIZE);
    return i * SIZE + 24 * (1-widen(i,z)) * (mix(hash(i,j,1), hash(i,j+1,1), ease(12,52,z-j*SIZE)) - .5);
  };
  const roadX = (i, z) => i * SIZE + 14 * (noise(i*SIZE,z,48,2) - .5);
  // Geçişin iki başı aynı eksende. Köprünün hemen önünde viraj yok.
  const roadZ = (j, x) => j * SIZE + 14 * ease(23,64,Math.abs(x-riverColumn(cell(x))*SIZE)) * (noise(x,j*SIZE,48,3) - .5);
  // Kent ve hemen çevresi düzdür, kırın tepeleri ondan uzaklaştıkça yükselir.
  function level(a,b) {
    const c = region(cell(a),cell(b)), out = (v,lo,hi) => Math.max(0, lo*SIZE-HALF-v, v-hi*SIZE-HALF);
    const far = Math.hypot(out(a,c.i0,c.i1), out(b,c.j0,c.j1));
    return mix(.32 + noise(a,b,260,63)-.5, 1.4 + 3.2*(noise(a,b,96,9)-.5), ease(0,64,far));
  }
  /** Nehir yatağı ve kıyısı. Kır ve kent aynı oyuğu kullanır. */
  function carve(i, a, b, h) {
    const valley = 1-ease(22,31,Math.abs(a-i*SIZE));
    if (!valley) return { h, bank:0, shore:Infinity };
    const j = cell(b), main = j%2===0, t = widen(i,b), wall = ease(.9,1,t), dz = Math.abs(b-j*SIZE);
    const shore = Math.abs(a-riverX(i,b)) - mix(CREEK,QUAY,t);
    const bed = mix(main ? -1.65 : mix(-.55,-1.65,ease(3,7,dz)), -2.6, t);
    const lip = mix(main ? .16 : mix(.04,.16,ease(3,9,dz)), LIP, t);
    // Rıhtımda toprak taş kaplamanın altında dikçe iner, yarığı kaplama örter.
    const rise = mix(ease(-2.6,2.4,shore), Math.min(1,Math.max(0,shore-1)), wall);
    return { h:mix(h,mix(bed,lip,rise),valley), bank:(1-ease(-.6,4.4,shore))*ease(2,5,dz)*(1-wall), shore };
  }
  function crossingAt(i, j) {
    const type = urban(i,j) ? region(i,j).crossings[j] : j%2 ? 'ford' : 'bridge';
    if (!type) return null;
    const z = j*SIZE, [w,d] = SPANS[type];
    return { type, x:riverX(i,z), z, bridge:type!=='ford', w, d, rot:0 };
  }
  /** Her yakada parça başına en çok bir merdiven. z çift sayıdır, ikişer metrelik su katılarıyla örtüşür. */
  function stairsAt(i, j) {
    const out = [];
    if (urban(i,j)) for (const side of [-1,1]) {
      const z = j*SIZE + (hash(i,j,side<0?71:72)<.5 ? -1 : 1)*(12+2*Math.floor(hash(i,j,side<0?73:74)*6));
      if (widen(i,z-6)===1 && widen(i,z+6)===1) out.push({ side, z });
    }
    return out;
  }
  /** Toprağın üstündeki yapılar: tabliye, rıhtım taşı ve suya inen basamaklar. Yoksa undefined. */
  function platform(i, c, stairs) {
    return (x, z) => {
      if (c?.bridge && Math.abs(z-c.z)<=c.d/2 && Math.abs(x-c.x)<=c.w/2) return c.type==='bridge' ? DECK : deckY(c,x-c.x);
      if (widen(i,z) < 1) return;
      const dx = x-i*SIZE, shore = Math.abs(dx)-QUAY;
      if (shore>=0 && shore<=COPING) return LIP;
      if (shore<0 && shore>=-STEPS && stairs.some(s => s.side*dx>0 && Math.abs(z-s.z)<=2)) return mix(LIP, -.25, Math.min(1,-shore/3.4));
    };
  }
  const facing = (c,i,j) => Math.abs(i-c.river) >= Math.abs(j-c.hub) ? (i<c.river ? 0 : 1) : (j<c.hub ? 2 : 3);
  function zone(i, j) {
    if (riverColumn(i) === i) return 'river';
    if (urban(i,j)) return 'city';
    // İki ana yoldan birinde peron kurulur. Ötekinde hat yolun içinden geçer.
    if (rail(i) && j % 2 === 0 && mod(j,4) === (hash(i,Math.floor(j/4),91)<.5 ? 0 : 2)) return 'station';
    // Kentin her çıkışı ayrı bir yere açılır. Uzaklaşınca kuşaklar yer değiştirir, tek tük parça karışır.
    const c = region(i,j), dx = i-c.river, dz = j-c.hub, k = hash(i,j,4), side = facing(c,i,j);
    const ring = Math.max(Math.abs(dx),Math.abs(dz)) > 5 || k > .88 ? 2 : 0;
    const type = c.sides[(side+ring)%5];
    // Yolu olmayan parçaya ev ve fabrika kurulmaz.
    return east(i,j) || (type!=='town' && type!=='works') ? type : type==='town' ? 'farm' : 'pine';
  }
  const air = (i,j) => { const c = urban(i,j); return c ? characters[c.character].air ?? zones.city : zones[zone(i,j)]; };
  function label(i,j) {
    const type = zone(i,j);
    if (type==='river') return NAMES[crossingAt(i,j)?.type] ?? 'Rıhtım';
    if (type!=='city') return zones[type][0];
    return cityOf(urban(i,j)).label(i,j);
  }
  function climate(x, z) {
    const i = Math.floor(x/SIZE), j = Math.floor(z/SIZE);
    const u = ease(10,54,x-i*SIZE), v = ease(10,54,z-j*SIZE);
    const near = [[i,j],[i+1,j],[i,j+1],[i+1,j+1]], banks = near.map(([p,q]) => +(riverColumn(p)===p));
    const [a,b,c,d] = near.map(p => air(...p)); // kentte nehrin sisi de kentin
    const at = k => mix(mix(a[k] ?? 0, b[k] ?? 0, u), mix(c[k] ?? 0, d[k] ?? 0, u), v);
    const town = mix(mix(+!!urban(...near[0]), +!!urban(...near[1]), u), mix(+!!urban(...near[2]), +!!urban(...near[3]), u), v);
    return { name: label(cell(x),cell(z)), fog: at(1), light: at(2), wind: at(3), echo: at(4),
      r: at(5), g: at(6), b: at(7), ash:at(8), paper:at(9), mill:at(10), town, water:mix(mix(banks[0],banks[1],u),mix(banks[2],banks[3],u),v) };
  }

  function plan(i, j) {
    const x = i * SIZE, z = j * SIZE, type = zone(i,j), sites = [], roads = [], rails = [];
    const main = j % 2 === 0, c = urban(i,j), city = !!c;
    const line = fn => Array.from({length: 33}, (_, n) => fn(n*2 - HALF));
    const river = type === 'river' ? line(t => [riverX(i,z+t), z+t]) : null;
    const crossing = river && crossingAt(i,j), stairs = river && stairsAt(i,j);
    const water = river && { crossing, stairs, half:z=>riverHalf(i,z), platform:platform(i,crossing,stairs) };
    if (city) {
      const whole = cityOf(c);
      return {i,j,x,z,id:key(i,j),type,city,...whole.chunk(i,j),rails:[],track:null,river,crossing:null,...water,trench:[],
        surface:whole.surface,verge:c.sides[facing(c,i,j)],seed:hash(i,j,29)*4294967296|0};
    }
    const left = east(i-1,j) ? -Infinity : x-23, right = east(i+1,j) ? Infinity : x+23;
    const width = main ? 3.45 : 2.15;
    if (east(i,j)) roads.push([line(t => { const a = Math.max(left, Math.min(right,x+t)); return [a, roadZ(j,a)]; }), width]);
    if (north(i)) roads.push([line(t => { return [roadX(i,z+t),z+t]; }), 2.6]);
    const track = rail(i) ? x + 13 : null;
    if (track !== null) rails.push([[track,z-HALF],[track,z+HALF]]);
    const trench = [];
    if (type === 'trench') {
      const side = hash(i,j,81) < .5 ? -1 : 1;
      for (let n = 0; n <= 6; n++) trench.push([x - 27 + 9*n, z + side*(17 + 4*(n%2) + hash(i,j,82+n)*2)]);
    }
    function lot(kind, dx, dz, w, d, n) {
      const a = x + dx, b = z + dz, direction = Math.sign(dz);
      const site = { kind, x:a, z:b, w, d, rot: direction < 0 ? 0 : Math.PI, open:true, y:level(a,b), variant:hash(i,j,120+n) };
      sites.push(site);
      if (east(i,j)) {
        site.drive = [[a,roadZ(j,a)], [a,b-direction*d/2]];
        roads.push([site.drive, kind === 'works' ? 2.25 : 1.25]);
      }
    }
    if (type === 'town' || type === 'works' || type === 'farm') {
      const slots = [[-1,-1],[1,1],[1,-1],[-1,1]];
      const shift = Math.floor(hash(i,j,5)*4);
      for (let n=0; n<4; n++) {
        const [a,b] = slots[(n+shift)%4];
        if (track !== null && a > 0) continue;
        if (!east(i,j)) continue;
        const big = type === 'works' && !sites.length;
        lot(big ? 'works' : type === 'farm' ? 'barn' : 'house',
          a*(18+hash(i,j,12+n)*2), b*(18+hash(i,j,16+n)*3),
          big ? 14 : 8 + hash(i,j,32+n)*3, big ? 12 : 6 + hash(i,j,36+n)*3, n);
        if (sites.length >= (type === 'town' ? 3 + (hash(i,j,6) > .55) : type === 'works' ? 2 : 1)) break;
      }
    }
    // Kentin hemen dışındaki tarla, çamlık ve siper hattında yol kenarında tek bir ev kalmış.
    const rim = region(i,j), near = i===rim.i0-1 || i===rim.i1+1, off = trench.length ? -Math.sign(trench[0][1]-z) : sites.length ? -Math.sign(sites[0].z-z) : hash(i,j,83)<.5 ? -1 : 1;
    if (near && east(i,j) && ['farm','pine','trench'].includes(type)) lot('house', (sites.length ? Math.sign(sites[0].x-x) : track!==null ? -1 : 1)*(-19), off*(18+hash(i,j,84)*3), 8+hash(i,j,85)*3, 6+hash(i,j,86)*2, 9);
    if (type === 'station') lot('station', -5, hash(i,j,7) < .5 ? -21 : 21, 14, 9, 0);
    // Toprak kotu ile yol boyası aynı veriden örneklenir.
    function surface(a,b) {
      let road = north(i) ? Math.abs(a-roadX(i,b))-2.6 : 9, dirt = 1-ease(0,3,road);
      if (east(i,j)) {
        const end = Math.max(0,left-a,a-right);
        const lane = Math.sqrt(end*end+(b-roadZ(j,a))**2)-width;
        dirt = main ? dirt*ease(-1,2,lane) : Math.max(dirt,1-ease(0,3,lane));
        road = Math.min(road,lane);
      }
      let h = level(a,b), pad = 0, cut = 0;
      for (const s of sites) {
        const edge = Math.max(Math.abs(a-s.x)-s.w/2, Math.abs(b-s.z)-s.d/2);
        const k = 1-ease(1.5,4,edge);
        pad = Math.max(pad,k); h = mix(h,s.y,k);
        if (!s.drive) continue;
        const [[,p],[,q]] = s.drive;
        road = Math.min(road,Math.max(Math.abs(a-s.x)-(s.kind==='works'?2.25:1.25), Math.min(p,q)-b, b-Math.max(p,q)));
      }
      if (trench.length && a >= x-30 && a <= x+30) {
        const t = Math.max(0, Math.min(5.9999,(a-x+27)/9)), n = Math.floor(t);
        const dist = Math.abs(b-mix(trench[n][1],trench[n+1][1],t-n));
        cut = (1-ease(1,3.3,dist)) * (1-ease(24,30,Math.abs(a-x))) * ease(1,4,road);
      }
      h += ((noise(a,b,20,10)-.5)*1.35 + (noise(a,b,5,11)-.5)*.34) * ease(0,5,road) * (1-pad);
      h -= cut * 1.15;
      if (track !== null) h = mix(h,1.5,1-ease(4,10,Math.abs(a-track)));
      return { ...(river ? carve(i,a,b,h) : {h,bank:0,shore:Infinity}), road, pad, cut, dirt };
    }
    return {i,j,x,z,id:key(i,j),type,city,sites,around:[],roads,rails,track,river,crossing:null,...water,trench,surface,seed:hash(i,j,29)*4294967296|0};
  }
  const { start } = cityOf(urban(0,0));
  return {hash,zone,label,climate,plan,roadZ,roadX,riverX,riverHalf,riverColumn,urban,cityOf,start};
}
