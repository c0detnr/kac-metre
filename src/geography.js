// Metre cinsinden dünya planı. Komşuyu üretmeden de yol, kıyı ve yer kotu sorgulanabilir.
export const SIZE = 64, HALF = SIZE / 2;
export const cell = x => Math.floor((x + HALF) / SIZE);
export const key = (i, j) => i + ',' + j;
const mod = (a, n) => (a % n + n) % n;
const mix = (a, b, t) => a + (b - a) * t;
function ease(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Sis, gök ışığı, rüzgâr, metal yankısı, ufkun RGB çarpanları
export const zones = {
  city: ['Şehir merkezi', 1.17, .87, .48, .87, .99, .94, .89],
  river: ['Taşkın ovası', 1.45, .94, .8, .2, .83, 1.08, 1.15],
  town: ['Banliyö', 1, .97, .62, .45, 1.06, 1, .92],
  station: ['Tren istasyonu', 1.09, .93, .9, 1, .91, .98, 1.12],
  works: ['Sanayi kuşağı', 1.25, .88, .74, .9, 1.19, .95, .79],
  pine: ['Yanmış çamlık', 1.28, .74, .44, 0, 1.08, .98, .87],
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
  // İki kuzey yolu arasında bir havza. Her ana yolun köprüsü, ara yolun sığlığı var.
  const riverColumn = i => {
    const band = Math.floor(i / 6);
    return band * 6 + (hash(band, 0, 21) < .5 ? 1 : 2);
  };
  // Her havzada nehrin iki yakasına yayılan bir kent. İlk oturum daima bir ana caddede açılır.
  function urban(i,j) {
    const band = Math.floor((i+1)/6), row = Math.round(j/8);
    const hub = row*8 + (band===0 && row===0 ? 0 : (Math.floor(hash(band,row,44)*3)-1)*2);
    return i-band*6<=3 && Math.abs(j-hub)<=1;
  }
  const east = (i,j) => j%2===0 || mod(i,6)<=3 || urban(i,j);
  const north = (i,j) => i%3===0 || (urban(i,j) && riverColumn(i)!==i);
  const rail = i => mod(i, 6) === 4;
  const riverX = (i, z) => {
    const j = Math.floor(z / SIZE);
    return i * SIZE + 24 * (mix(hash(i,j,1), hash(i,j+1,1), ease(12,52,z-j*SIZE)) - .5);
  };
  const roadX = (i, z) => i * SIZE + (urban(i,cell(z)) ? 3 : 14) * (noise(i*SIZE,z,48,2) - .5);
  function roadZ(j, x) {
    const i = cell(x), u = Math.abs(x - i * SIZE);
    // Geçişin iki başı aynı eksende. Köprünün hemen önünde viraj yok.
    const bend = noise(x, j*SIZE, 48, 3) - .5;
    return j * SIZE + (riverColumn(i) === i ? 3*bend*ease(23,32,u) : (urban(i,j)?3:14)*bend);
  }
  function zone(i, j) {
    if (riverColumn(i) === i) return 'river';
    if (urban(i,j)) return 'city';
    // İki ana yoldan birinde peron kurulur. Ötekinde hat yolun içinden geçer.
    if (rail(i) && j % 2 === 0 && mod(j,4) === (hash(i,Math.floor(j/4),91)<.5 ? 0 : 2)) return 'station';
    const k = hash(i,j,4);
    if (j % 2 === 0 || north(i,j)) {
      if (mod(i,6) === 3 && j % 2 === 0) return 'works';
      return k < .48 ? 'town' : k < .72 ? 'farm' : k < .85 ? 'works' : 'trench';
    }
    return k < .48 ? 'pine' : k < .75 ? 'trench' : 'farm';
  }
  function label(i,j) {
    const type = zone(i,j);
    if (type==='river') return j%2 ? 'Sığlık' : 'Köprü';
    if (type!=='city') return zones[type][0];
    if (j%2) return mod(i,2) ? 'Pazar yeri' : 'Konutlar';
    if (mod(i,6)===0) return 'Şehir merkezi';
    if (mod(i,6)===5) return 'İstasyon caddesi';
    return mod(i,6)===3 ? 'Doğu mahallesi' : 'Rıhtım';
  }
  function climate(x, z) {
    const i = Math.floor(x/SIZE), j = Math.floor(z/SIZE);
    const u = ease(10,54,x-i*SIZE), v = ease(10,54,z-j*SIZE);
    const a = zones[zone(i,j)], b = zones[zone(i+1,j)], c = zones[zone(i,j+1)], d = zones[zone(i+1,j+1)];
    const at = k => mix(mix(a[k], b[k], u), mix(c[k], d[k], u), v);
    const share = type => mix(mix(+(a===type), +(b===type), u), mix(+(c===type), +(d===type), u), v);
    return { name: label(cell(x),cell(z)), fog: at(1), light: at(2), wind: at(3), echo: at(4),
      r: at(5), g: at(6), b: at(7), ash:share(zones.pine), mill:share(zones.works), water:share(zones.river) };
  }

  function plan(i, j) {
    const x = i * SIZE, z = j * SIZE, type = zone(i,j), sites = [], roads = [], rails = [];
    const main = j % 2 === 0, city = urban(i,j);
    const line = fn => Array.from({length: 33}, (_, n) => fn(n*2 - HALF));
    const river = type === 'river' ? line(t => [riverX(i,z+t), z+t]) : null;
    const crossing = river && { x: riverX(i,z), z, bridge: main, w: 20, d: main ? 7 : 6, rot: 0 };
    const left = east(i-1,j) ? -Infinity : x-23, right = east(i+1,j) ? Infinity : x+23;
    const top = north(i,j-1) ? -Infinity : z-23, bottom = north(i,j+1) ? Infinity : z+23;
    const width = main ? 3.45 : 2.15;
    if (east(i,j)) roads.push([line(t => { const a = Math.max(left, Math.min(right,x+t)); return [a, roadZ(j,a)]; }), width]);
    if (north(i,j)) roads.push([line(t => { const b = Math.max(top,Math.min(bottom,z+t)); return [roadX(i,b),b]; }), 2.6]);
    const track = rail(i) ? x + 13 : null;
    if (track !== null) rails.push([[track,z-HALF],[track,z+HALF]]);
    const trench = [];
    if (type === 'trench') {
      const side = hash(i,j,81) < .5 ? -1 : 1;
      for (let n = 0; n <= 6; n++) trench.push([x - 27 + 9*n, z + side*(17 + 4*(n%2) + hash(i,j,82+n)*2)]);
    }
    const level = (a,b) => 1.4 + 3.2*(noise(a,b,96,9)-.5);
    const centerY = level(x,z);
    function lot(kind, dx, dz, w, d, n) {
      const a = x + dx, b = z + dz, direction = Math.sign(dz);
      const site = { kind, x:a, z:b, w, d, rot: direction < 0 ? 0 : Math.PI, open:true, y:level(a,b), variant:hash(i,j,120+n) };
      sites.push(site);
      if (city) site.y = centerY;
      if (kind==='yard') return;
      if (east(i,j)) {
        site.drive = [[a,roadZ(j,a)], [a,b-direction*d/2]];
        roads.push([site.drive, kind === 'works' ? 2.25 : 1.25]);
      }
    }
    if (type==='city') {
      const shift = Math.floor(hash(i,j,92)*4);
      const market = j%2 && i%2;
      for (let n=0;n<4;n++) {
        const sx = n%2 ? 1 : -1, sz = n<2 ? -1 : 1;
        const style=(n+shift)%4, dx=sx*(17+hash(i,j,94+n)*.9);
        if (market && style===3) continue;
        lot('block', dx, sz*(12+hash(i,j,98+n)*1.6), 20, 9, n);
        sites.at(-1).style = style;
        if (style===1 || style===2 || hash(i,j,102+n)>.74) {
          lot('yard', sx*(14+hash(i,j,106+n)*6), sz*23.5, 14, 7, n+4);
          sites.at(-1).style = 4 + ((n+shift)%2);
        }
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
    if (type === 'station') lot('station', -5, hash(i,j,7) < .5 ? -21 : 21, 14, 9, 0);
    // Toprak kotu ile yol boyası aynı veriden örneklenir.
    function surface(a,b) {
      const endZ = Math.max(0,top-b,b-bottom);
      let road = north(i,j) ? Math.sqrt(endZ*endZ+(a-roadX(i,b))**2)-2.6 : 9;
      if (east(i,j)) {
        const end = Math.max(0,left-a,a-right);
        road = Math.min(road,Math.sqrt(end*end+(b-roadZ(j,a))**2)-width);
      }
      let h = level(a,b), pad = 0, bank = 0, cut = 0;
      for (const s of sites) {
        const edge = Math.max(Math.abs(a-s.x)-s.w/2, Math.abs(b-s.z)-s.d/2);
        const k = 1-ease(1.5,city?3:4,edge);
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
      if (type==='city') {
        const edge = Math.max(Math.abs(a-x),Math.abs(b-z));
        h = mix(centerY,h,ease(27,31,edge));
      }
      if (track !== null) h = mix(h,1.5,1-ease(4,10,Math.abs(a-track)));
      if (river) {
        const r = Math.abs(a-riverX(i,b)), edge = Math.abs(a-x);
        const valley = 1-ease(22,31,edge);
        const bed = main ? -1.65 : mix(-.55,-1.65,ease(3,7,Math.abs(b-z)));
        const lip = main ? .16 : mix(.04,.16,ease(3,9,Math.abs(b-z)));
        h = mix(h,mix(bed,lip,ease(4,9,r)), valley);
        bank = (1-ease(6,11,r))*ease(2,5,Math.abs(b-z));
      }
      return { h, road, bank, pad, cut };
    }
    return {i,j,x,z,id:key(i,j),type,city,sites,roads,rails,track,river,crossing,trench,surface,seed:hash(i,j,29)*4294967296|0};
  }
  const start = { x: -24, z: roadZ(0,-24), yaw: Math.atan2(21, roadZ(0,-24)-roadZ(0,-3)) };
  return {hash,zone,label,climate,plan,roadZ,roadX,riverX,riverColumn,start};
}
