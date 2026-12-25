// Bütün şehrin saf planı. Önce adalar ve sokaklar bölünür, sonra parçalar bu planın kendi payını okur.
// Dışbükey adalar düz "plan uzayında" bölünür, en son yumuşakça bükülür. Nehrin iki yanı bükülmez.
import { SIZE, HALF, cell, key, ease, mix } from './geography.js';

const GRID = 8, REACH = 6, BANK = 34; // rıhtım sokağının nehir ekseninden uzaklığı
const BOULEVARD = 4.6, PAVEMENT = 2.6;

/** Dönük dikdörtgenin dışına uzaklık (içeride eksi). x-z düzleminde rot, Three.js y dönüşüdür. */
export function boxDistance(s, x, z) {
  const c = Math.cos(s.rot ?? 0), n = Math.sin(s.rot ?? 0), a = x - s.x, b = z - s.z;
  return Math.max(Math.abs(a*c - b*n) - s.w/2, Math.abs(a*n + b*c) - s.d/2);
}
export const place = (s, u, v) => {
  const c = Math.cos(s.rot), n = Math.sin(s.rot);
  return [s.x + u*c + v*n, s.z - u*n + v*c];
};
const corners = s => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => place(s, u*s.w/2, v*s.d/2));
export function overlap(a, b) {
  const p = corners(a), q = corners(b);
  for (const rot of [a.rot, a.rot + Math.PI/2, b.rot, b.rot + Math.PI/2]) {
    const c = Math.cos(rot), n = Math.sin(rot), on = list => list.map(([x,z]) => x*c - z*n);
    const u = on(p), v = on(q);
    if (Math.max(...u) <= Math.min(...v) || Math.max(...v) <= Math.min(...u)) return false;
  }
  return true;
}
const middle = p => p.reduce(([a,b],[x,z]) => [a + x/p.length, b + z/p.length], [0,0]);
const within = (p, x, z) => {
  let sign = 0;
  for (let k=0; k<p.length; k++) {
    const a = p[k], b = p[(k+1)%p.length], s = Math.sign((b[0]-a[0])*(z-a[1]) - (b[1]-a[1])*(x-a[0]));
    if (s && sign && s !== sign) return false;
    sign ||= s;
  }
  return true;
};
/** Adayı doğruyla ikiye böler. widths[k], k. köşeden çıkan kenardaki sokağın yarı genişliği. */
function split({p, widths}, x, z, ux, uz, width) {
  const parts = [{p:[],widths:[]},{p:[],widths:[]}], ends = [];
  const add = (side, point, w) => { parts[side].p.push(point); parts[side].widths.push(w); };
  p.forEach((a,k) => {
    const b = p[(k+1)%p.length], s = ux*(a[1]-z) - uz*(a[0]-x), t = ux*(b[1]-z) - uz*(b[0]-x), side = +(s<0);
    add(side, a, widths[k]);
    if ((s<0) === (t<0)) return;
    const m = [mix(a[0],b[0],s/(s-t)), mix(a[1],b[1],s/(s-t))];
    add(side, m, width); add(1-side, m, widths[k]); ends.push(m);
  });
  return { parts, ends };
}
function extent(p, ux, uz) {
  const u = p.map(([x,z]) => x*ux + z*uz), v = p.map(([x,z]) => z*ux - x*uz);
  return [Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)];
}
function longest(p) {
  let best = [1,0], size = 0;
  p.forEach((a,k) => {
    const b = p[(k+1)%p.length], l = Math.hypot(b[0]-a[0], b[1]-a[1]);
    if (l > size) { size = l; best = [(b[0]-a[0])/l, (b[1]-a[1])/l]; }
  });
  return best;
}

export function cityPlan({ i0, i1, j0, j1, river, hub, seed }, { noise, level, carve, roadX, roadZ }) {
  let state = seed;
  const rnd = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (a,b) => a + (b-a)*rnd(), pick = list => list[Math.floor(rnd()*list.length)];
  const x0 = i0*SIZE-HALF, x1 = i1*SIZE+HALF, z0 = j0*SIZE-HALF, z1 = j1*SIZE+HALF, rx = river*SIZE, axis = hub*SIZE;
  const warp = ([x,z]) => {
    const k = ease(BANK+4, BANK+60, Math.abs(x-rx));
    return [x + 16*k*(noise(x,z,85,61)-.5), z + 26*k*(noise(x,z,85,62)-.5)];
  };

  // --- Sokaklar ve adalar
  const streets = [], outlines = [], blocks = [];
  const street = (a, b, w) => streets.push({ a, b, w, id: streets.length });
  function divide(block, depth) {
    const [u,v] = longest(block.p), size = extent(block.p,u,v), [mx,mz] = middle(block.p);
    if (Math.max(...size) < 78 || size[0]*size[1] < 3300) { blocks.push(block); return; }
    const width = depth < 1 ? 3.6 : depth < 2 ? 3.1 : 2.3;
    const along = size[0] >= size[1];
    for (let n=0; n<8; n++) {
      const turn = range(-.24,.24), c = Math.cos(turn), s = Math.sin(turn), [du,dv] = along ? [-v,u] : [u,v];
      const off = range(-.13,.13)*Math.max(...size), x = mx + (along?u:-v)*off, z = mz + (along?v:u)*off;
      const { parts, ends } = split(block, x, z, du*c-dv*s, du*s+dv*c, width);
      if (ends.length !== 2 || parts.some(q => Math.min(...extent(q.p,...longest(q.p))) < 37)) continue;
      street(...ends, width);
      for (const q of parts) divide(q, depth+1);
      return;
    }
    blocks.push(block);
  }
  for (const side of [-1,1]) {
    const inner = rx + side*BANK, outer = side<0 ? x0+range(20,26) : x1-range(20,26), top = z0+range(24,32), bottom = z1-range(24,32);
    const cut = () => [outer - side*range(20,38), range(24,50)], [ax,az] = cut(), [bx,bz] = cut();
    const outline = { p:[[inner,top],[ax,top],[outer,top+az],[outer,bottom-bz],[bx,bottom],[inner,bottom]], widths:Array(6).fill(3.3) };
    outlines.push(outline.p);
    outline.p.forEach((a,k) => { if (k<5) street(a, outline.p[k+1], 3.3); });
    street([inner, roadZ(j0,inner)], [inner, roadZ(j1,inner)], 3.3);
    const halves = split(outline, inner, axis, 1, 0, BOULEVARD);
    street(...halves.ends, BOULEVARD);
    halves.parts.forEach(q => divide(q, 0));
  }
  const bent = outlines.map(p => p.flatMap((a,k) => {
    const b = p[(k+1)%p.length];
    return Array.from({length:12}, (_,n) => warp([mix(a[0],b[0],n/12), mix(a[1],b[1],n/12)]));
  }));
  const inTown = (x,z) => bent.some(p => {
    let on = false;
    for (let k=0, l=p.length-1; k<p.length; l=k++) {
      const [ax,az] = p[k], [bx,bz] = p[l];
      if ((az>z) !== (bz>z) && x < (bx-ax)*(z-az)/(bz-az)+ax) on = !on;
    }
    return on;
  });

  // --- Kır yollarının uzantıları ve nehir geçitleri. Kenarda kırla aynı işlevi kullanır.
  const links = [];
  function link(across, k, from, stop, w) {
    const step = Math.sign(stop-from);
    let t = from;
    while (t !== stop && !(across ? inTown(t, roadZ(k,t)) : inTown(roadX(k,t), t))) t += step;
    links.push({ across, k, w, lo:Math.min(from-20*step,t), hi:Math.max(from-20*step,t) });
  }
  for (let j=j0; j<=j1; j++) {
    links.push({ across:true, k:j, w:j%2 ? 2.15 : 3.45, lo:rx-BANK, hi:rx+BANK });
    if (j%2 === 0) { link(true,j,x0,rx-BANK,3.45); link(true,j,x1,rx+BANK,3.45); }
  }
  for (let i=i0; i<=i1; i++) if (i%3 === 0) { link(false,i,z0,z1,2.6); link(false,i,z1,z0,2.6); }

  // --- Yakın sorgu ızgarası. Yükseklik ve yol uzaklığı parçadan bağımsızdır.
  // Kenardan iki göz (16 m) dışarıyı da kapsar: komşu parça sınırın hemen ötesini sorar.
  const gx = x => Math.floor((x-x0)/GRID)+2, gz = z => Math.floor((z-z0)/GRID)+2, nx = gx(x1)+3, nz = gz(z1)+3;
  const grid = Array.from({length:nx*nz}, () => ({ segs:[], links:[], sites:[] })), empty = { segs:[], links:[], sites:[] };
  function store(kind, o, ax, az, bx, bz, r) {
    for (let j=Math.max(0,gz(Math.min(az,bz)-r)); j<=Math.min(nz-1,gz(Math.max(az,bz)+r)); j++)
      for (let i=Math.max(0,gx(Math.min(ax,bx)-r)); i<=Math.min(nx-1,gx(Math.max(ax,bx)+r)); i++) grid[j*nx+i][kind].push(o);
  }
  const near = (x,z) => { const i = gx(x), j = gz(z); return i<0 || j<0 || i>=nx || j>=nz ? empty : grid[j*nx+i]; };
  const stations = new Map(), roads = new Map(), into = (map, id, o) => { if (!map.has(id)) map.set(id,[]); map.get(id).push(o); };
  /** [çizgi, yarı genişlik, sokak]. Sokağı parçalara böler; her çizgi parçanın bir adım dışına taşar ki haritada kopukluk olmasın. */
  function lay(line, w, street) {
    let run, id;
    line.forEach((p,n) => {
      const here = key(cell(p[0]), cell(p[1]));
      if (here !== id) { run?.push(p); run = n ? [line[n-1]] : []; into(roads, here, [run,w,street]); id = here; }
      run.push(p);
    });
  }
  for (const s of streets) {
    const count = Math.max(1, Math.round(Math.hypot(s.b[0]-s.a[0], s.b[1]-s.a[1])/2));
    const line = Array.from({length:count+1}, (_,n) => warp([mix(s.a[0],s.b[0],n/count), mix(s.a[1],s.b[1],n/count)]));
    lay(line, s.w, s.id);
    line.forEach(([x,z],n) => {
      const [ax,az] = line[Math.max(0,n-1)], [bx,bz] = line[Math.min(count,n+1)], l = Math.hypot(bx-ax,bz-az);
      into(stations, key(cell(x),cell(z)), { x, z, tx:(bx-ax)/l, tz:(bz-az)/l, w:s.w, street:s.id, n });
    });
    for (let n=0; n<count; n+=3) {
      const a = line[n], b = line[Math.min(count,n+3)];
      store('segs', { ax:a[0], az:a[1], dx:b[0]-a[0], dz:b[1]-a[1], l:(b[0]-a[0])**2+(b[1]-a[1])**2, w:s.w }, ...a, ...b, s.w+REACH);
    }
    if (s.w === BOULEVARD && s.a[0] < rx) s.line = line;
  }
  for (const l of links) {
    const at = t => l.across ? [t, roadZ(l.k,t)] : [roadX(l.k,t), t];
    const lo = Math.max(l.lo, l.across ? x0 : z0), hi = Math.min(l.hi, l.across ? x1 : z1), count = Math.max(1, Math.round((hi-lo)/2));
    lay(Array.from({length:count+1}, (_,n) => at(mix(lo,hi,n/count))), l.w);
    const base = l.k*SIZE, wide = l.w+REACH+7;
    if (l.across) store('links', l, l.lo, base, l.hi, base, wide); else store('links', l, base, l.lo, base, l.hi, wide);
  }
  function road(x,z) {
    const { segs, links } = near(x,z);
    let best = REACH;
    for (const s of segs) {
      const t = Math.max(0, Math.min(1, ((x-s.ax)*s.dx + (z-s.az)*s.dz)/s.l));
      const a = x-s.ax-t*s.dx, b = z-s.az-t*s.dz;
      best = Math.min(best, Math.sqrt(a*a + b*b) - s.w); // zemin her köşede sorar, hypot belirgin yavaş
    }
    for (const l of links) {
      const [t,off] = l.across ? [x, z-roadZ(l.k,x)] : [z, x-roadX(l.k,z)];
      best = Math.min(best, Math.hypot(Math.max(0, l.lo-t, t-l.hi), off) - l.w);
    }
    return best;
  }

  // --- Binalar sokağa dizilir. Ön ve arka kapının önü açık kalır.
  const sites = [], stalls = new Map(), squares = new Set();
  const grown = s => ({ ...s, d:s.d+3.6 });
  function fits(s) {
    if (corners(s).some(([x,z]) => road(x,z) < 1.7)) return false;
    for (const [ax,az,bx,bz] of corners(s).map((a,k,p) => [...a,...p[(k+1)%4]])) {
      const n = Math.ceil(Math.hypot(bx-ax,bz-az)/3);
      for (let k=0; k<n; k++) if (road(mix(ax,bx,k/n), mix(az,bz,k/n)) < 1.7) return false;
      if (Math.abs(ax-rx) < 31) return false;
    }
    const others = new Set(corners(grown(s)).concat([[s.x,s.z]]).flatMap(([x,z]) => near(x,z).sites));
    for (const o of others) if (overlap(grown(s),o) || overlap(s,grown(o))) return false;
    return true;
  }
  function build(x, z, rot, style, y) {
    const yard = style > 3, s = { kind:yard?'yard':'block', style, x, z, w:yard?14:20, d:yard?7:style===3?15:9, rot, open:true, y, variant:rnd(), n:sites.filter(o=>o.style===style).length };
    if (!fits(s)) return null;
    sites.push(s); store('sites', s, x, z, x, z, 15);
    return s;
  }
  // Bulvara bitişik, başlangıca yakın bir ada pazar meydanı olur.
  for (const [x,z] of [[rx-BANK-80,axis-35]]) {
    const gap = b => { const [a,c] = middle(b.p); return Math.hypot(a-x,c-z); };
    squares.add(blocks.reduce((a,b) => gap(b) < gap(a) ? b : a));
  }
  for (const block of blocks) {
    const [mx,mz] = middle(block.p), [cx,cz] = warp([mx,mz]), y = level(cx,cz), [u,v] = longest(block.p);
    if (squares.has(block)) {
      for (let i=-1; i<=1; i++) for (let j=-1; j<=1; j++) {
        const x = cx + u*i*7 - v*j*7, z = cz + v*i*7 + u*j*7;
        if (road(x,z) > 2.5) into(stalls, key(cell(x),cell(z)), { x, z, rot:Math.atan2(-v,u), fallen:rnd()<.45 });
      }
      continue;
    }
    const central = Math.hypot(mx-rx,mz-axis) < 110;
    let last;
    block.p.forEach((a,k) => {
      const b = block.p[(k+1)%block.p.length], length = Math.hypot(b[0]-a[0],b[1]-a[1]);
      const at = s => warp([mix(a[0],b[0],s/length), mix(a[1],b[1],s/length)]);
      for (let s=range(3,6); s<length;) {
        let style;
        do style = s<8 && rnd()<.75 ? 3 : pick(block.widths[k] === BOULEVARD ? [0,2,1,3,2,0] : central ? [0,2,1,3,1,2] : [1,2,1,0,4,5]); while (style === last);
        const half = style>3 ? 7 : 10;
        if (s + 2*half > length) break;
        const [x,z] = at(s+half), [px,pz] = at(s+half-1), [qx,qz] = at(s+half+1), l = Math.hypot(qx-px,qz-pz);
        let nx = -(qz-pz)/l, nz = (qx-px)/l;
        if ((cx-x)*nx + (cz-z)*nz < 0) { nx = -nx; nz = -nz; }
        const off = block.widths[k] + PAVEMENT + (style>3 ? 3.5 : style===3 ? 7.5 : 4.5);
        if (build(x+nx*off, z+nz*off, Math.atan2(-nx,-nz), style, y)) {
          last = style; s += 2*half + (rnd()<.7 ? .5 : range(3,6));
        } else s += 2;
      }
    });
    // Avlu yapıları
    for (let n=0; n<10; n++) {
      const p = [mx+range(-26,26), mz+range(-26,26)];
      if (!within(block.p,...p)) continue;
      const [x,z] = warp(p);
      if (road(x,z) < REACH) continue;
      build(x, z, Math.atan2(-v,u) + (rnd()<.5?0:Math.PI), pick([4,5]), y);
    }
  }
  const owned = new Map(), around = new Map();
  for (const s of sites) {
    const home = key(cell(s.x),cell(s.z));
    into(owned, home, s);
    // Duvarı komşu parçaya taşan bina o parçanın katılarına da girer; yükleme sırası fark etmez.
    const p = corners(s), xs = p.map(a=>a[0]), zs = p.map(a=>a[1]);
    for (let j=cell(Math.min(...zs)-1); j<=cell(Math.max(...zs)+1); j++) for (let i=cell(Math.min(...xs)-1); i<=cell(Math.max(...xs)+1); i++)
      if (key(i,j) !== home) into(around, key(i,j), s);
  }

  function surface(x,z) {
    const t = ease(3, 24, Math.min(x-x0, x1-x, z-z0, z1-z)), r = road(x,z);
    let h = level(x,z), pad = 0, sum = 0, total = 0, floor;
    for (const s of near(x,z).sites) {
      const edge = boxDistance(s,x,z), k = 1-ease(1.5,3.2,edge);
      if (edge <= 1e-6) floor = s.y;
      if (!k) continue;
      const w = k/(Math.max(0,edge)+.01)**2;
      pad = Math.max(pad,k); sum += w*s.y; total += w;
    }
    h += ((noise(x,z,20,10)-.5)*1.35 + (noise(x,z,5,11)-.5)*.34) * ease(0,5,r) * mix(1,.3,t);
    if (total) h = floor ?? mix(h, sum/total, pad);
    return { ...carve(river, x, z, h), road:r, pad, cut:0, town:t };
  }
  // Oyun, köprüden kırk metre içeride ve köprüye dönük başlar.
  const main = streets.find(s => s.line).line.toSorted((a,b) => a[0]-b[0]), first = main.findIndex(p => p[0] > rx-BANK-40);
  const [sx,sz] = main[first], [ex,ez] = main[first+8];
  return {
    sites, blocks, streets, rx, x0, x1, z0, z1, surface, road, inTown,
    start: { x:sx, z:sz, yaw:Math.atan2(ex-sx, sz-ez) },
    label(i,j) {
      if (stalls.has(key(i,j))) return 'Pazar meydanı';
      if (Math.abs(i-river) < 2 && Math.abs(j-hub) < 2) return 'Şehir merkezi';
      return j<hub ? 'Kuzey mahallesi' : j>hub ? 'Güney mahallesi' : i<river ? 'Batı mahallesi' : 'Doğu mahallesi';
    },
    chunk(i,j) {
      const id = key(i,j), get = map => map.get(id) ?? [];
      return { sites:get(owned), around:get(around), roads:get(roads), stations:get(stations), stalls:get(stalls), fringe:!inTown(i*SIZE,j*SIZE) && i!==river };
    },
  };
}
