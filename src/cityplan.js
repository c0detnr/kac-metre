// Bütün şehrin saf planı. Önce adalar ve sokaklar bölünür, sonra parçalar bu planın kendi payını okur.
// Dışbükey adalar düz "plan uzayında" bölünür, en son yumuşakça bükülür. Nehrin iki yanı bükülmez.
import { SIZE, HALF, LIP, cell, key, ease, mix } from './geography.js';

const GRID = 8, REACH = 6, BANK = 34; // rıhtım sokağının nehir ekseninden uzaklığı
const BOULEVARD = 4.6, PAVEMENT = 2.6;
const YARD = .5, PLAZA = 1; // zemin kaplaması: 0 toprak, YARD şehir avlusu, PLAZA beton plaka
// Bina stillerinin eni ve derinliği (city.js): panel, bitişik, dükkân, köşe, ev, avlu yapısı, atölye, anıt yapı
const WIDE = [20,20,20,20,14,14,20,20], DEEP = [9,9,9,15,7,7,15,15];
const WIDTHS = { great:4.2, broken:3.2, foot:1.2 }; // geçitlere inen yolun yarı eni

/**
 * Şehir karakterleri. Alan yazılmamışsa `center` geçerlidir.
 * avenue, inner, outer: bulvar, merkez ve kenar cephesinin bina stilleri; corner: köşe başı stili. lot: bölünmeyen adanın boyu, alanı, en dar yanı.
 * widths: sokakların yarı eni; tight: bitişik bina payı, gap: aradaki boşluk; yards: avlu yapısı denemesi, yard: stilleri.
 * squares: [nehirden, bulvardan uzaklık], ilki `square` türündedir; hurt: yıkık bina payı; trees: adadaki ağaç; garden: evler çitli.
 * lit: yanan lamba payı. scenes: enkaz sahnesinin sıklığı (0 yok), traces: aradaki izlerin sırası (wreckage.js).
 * air: geography.js `zones` satırı.
 */
export const characters = {
  center: { avenue:[0,2,1,3,2,0], inner:[0,2,1,3,1,2], outer:[1,2,1,0,4,5], corner:3, lot:[78,3300,37], widths:[3.6,3.1,2.3], tight:.7, gap:[3,6],
    yards:10, yard:[4,5], outside:[4,4,5], squares:[[-80,-35]], square:'market', trees:0, lit:.3, scenes:{}, traces:[0,1,2,3,4,5,6,7] },
  old: { avenue:[1,2,1,3], inner:[1,2,1,3], outer:[1,4,1,2], lot:[66,2500,31], widths:[3.1,2.3,2.3], tight:.93, hurt:.4, trees:2,
    traces:[2,7,0,3,5], scenes:{ tank:.7 }, air:['Eski nehir mahallesi',1.42,.86,.6,.82,.86,1.03,1.1,.1,.4] },
  ghost: { outer:[1,0,2,5], tight:.5, gap:[4,10], hurt:.96, yards:4, lit:0, trees:1,
    traces:[5,5,4,5,2,6], scenes:{ collapse:1.7, tank:1.2, post:0, barricade:.7 }, air:['Hayalet şehir',1.3,.76,.7,.97,1.05,.95,.85,1,.45] },
  industry: { avenue:[6,1,6,0], inner:[6,5,6,1], outer:[6,5,6,5,4], corner:6, lot:[98,5200,42], tight:.35, gap:[4,9], yards:16, yard:[5], outside:[5,4,6], square:'depot', hurt:.45, lit:.2,
    traces:[6,1,7,5,2], scenes:{ collapse:.7 }, air:['Sanayi bölgesi',1.3,.86,.6,.9,1.18,.96,.79,.55,.2,.7] },
  station: { avenue:[2,1,2,3], inner:[1,2,5,1,3], outer:[1,5,2,4], corner:1, square:'rail', hurt:.45,
    traces:[2,1,0,6,3], scenes:{}, air:['İstasyon mahallesi',1.12,.92,.75,.92,.9,.98,1.13,.2,.6] },
  suburb: { avenue:[1,2,4,1], inner:[4,1,4,5], outer:[4,5,4,1,4], corner:4, tight:.2, gap:[4,9], yards:7, garden:true, trees:7, hurt:.35, lit:.15,
    traces:[2,3,0,4,5], scenes:{ tank:.6, collapse:.6 }, air:['Bahçeli evler',.98,.97,.7,.5,1.06,1.01,.9,.1,.3] },
  civic: { avenue:[0,3,0,1], inner:[0,3,0,2], outer:[0,1,0,5], lot:[96,4800,42], widths:[4.2,3.6,2.6], tight:.3, gap:[5,11], yards:4,
    squares:[[-80,-35],[85,40]], square:'parade', trees:5, hurt:.35, traces:[1,0,6,1,3], scenes:{ post:1.4, barricade:1.3 }, air:['Hükümet mahallesi',1.02,.98,.9,.78,.97,1,1.03,.1,.8] },
  evacuated: { hurt:.1, tight:.6, trees:2, square:'muster', traces:[3,2,3,7,3,0], scenes:{ tank:0, convoy:0, collapse:0, fire:0, post:1.3, barricade:1.2 },
    lit:.4, air:['Boşaltılmış şehir',1.06,.93,.55,.84,1.05,1.03,.92,0,1] },
};

/** Kent köprüsünün yüksekliği; u nehir ekseninden uzaklık. Çökmüş köprünün orta açıklığı suya kadar V biçiminde inmiş. */
export function deckY(c, u) {
  const k = Math.min(1, Math.abs(u)/(c.w/2));
  if (c.type === 'broken') return mix(-.12, LIP+.25*(1-k), Math.min(1, Math.max(0, (Math.abs(u)-.8)/8.2)));
  return LIP + (c.type==='foot' ? 1.5 : .95)*(1-k*k);
}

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

export function cityPlan({ i0, i1, j0, j1, river, hub, seed, crossings, character }, { noise, level, carve, roadX, roadZ }) {
  const own = { ...characters.center, ...characters[character] };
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
    if (Math.max(...size) < own.lot[0] || size[0]*size[1] < own.lot[1]) { blocks.push(block); return; }
    const width = own.widths[Math.min(depth,2)];
    const along = size[0] >= size[1];
    for (let n=0; n<8; n++) {
      const turn = range(-.24,.24), c = Math.cos(turn), s = Math.sin(turn), [du,dv] = along ? [-v,u] : [u,v];
      const off = range(-.13,.13)*Math.max(...size), x = mx + (along?u:-v)*off, z = mz + (along?v:u)*off;
      const { parts, ends } = split(block, x, z, du*c-dv*s, du*s+dv*c, width);
      if (ends.length !== 2 || parts.some(q => Math.min(...extent(q.p,...longest(q.p))) < own.lot[2])) continue;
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
    street([inner,top], [inner,bottom], 3.3);
    const halves = split(outline, inner, axis, 1, 0, BOULEVARD);
    street(...halves.ends, BOULEVARD);
    halves.parts.forEach(q => divide(q, 0));
  }
  const bent = outlines.map(p => p.flatMap((a,k) => {
    const b = p[(k+1)%p.length];
    return Array.from({length:12}, (_,n) => warp([mix(a[0],b[0],n/12), mix(a[1],b[1],n/12)]));
  }));
  const encloses = (p,x,z) => {
    let on = false;
    for (let k=0, l=p.length-1; k<p.length; l=k++) {
      const [ax,az] = p[k], [bx,bz] = p[l];
      if ((az>z) !== (bz>z) && x < (bx-ax)*(z-az)/(bz-az)+ax) on = !on;
    }
    return on;
  };
  const inTown = (x,z) => bent.some(p => encloses(p,x,z));

  // --- Kır yollarının uzantıları ve nehir geçitleri. Kenarda kırla aynı işlevi kullanır.
  const links = [];
  function link(across, k, from, stop, w) {
    const step = Math.sign(stop-from);
    let t = from;
    while (t !== stop && !(across ? inTown(t, roadZ(k,t)) : inTown(roadX(k,t), t))) t += step;
    links.push({ across, k, w, end:t, lo:Math.min(from-20*step,t), hi:Math.max(from-20*step,t) });
  }
  for (let j=j0; j<=j1; j++) {
    if (crossings[j]) links.push({ across:true, k:j, w:WIDTHS[crossings[j]], lo:rx-BANK, hi:rx+BANK });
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
    s.stations = line.map(([x,z],n) => {
      const [ax,az] = line[Math.max(0,n-1)], [bx,bz] = line[Math.min(count,n+1)], l = Math.hypot(bx-ax,bz-az);
      const p = { x, z, tx:(bx-ax)/l, tz:(bz-az)/l, w:s.w, street:s.id, n };
      into(stations, key(cell(x),cell(z)), p);
      return p;
    });
    // Bordür taşı iki noktada birdir ve parça sınırının ötesine de uzanır.
    s.stations.forEach((p,n) => { if (n%2===0 && n<count) { const {x,z,tx,tz} = s.stations[Math.min(count,n+2)]; p.next = {x,z,tx,tz}; } });
    s.segs = [];
    for (let n=0; n<count; n+=3) {
      const a = line[n], b = line[Math.min(count,n+3)];
      const seg = { ax:a[0], az:a[1], dx:b[0]-a[0], dz:b[1]-a[1], l:(b[0]-a[0])**2+(b[1]-a[1])**2, w:s.w, street:s.id, at:2*n, len:2*(Math.min(count,n+3)-n) };
      s.segs.push(seg); store('segs', seg, ...a, ...b, s.w+REACH);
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

  /** Sokağa gerçek uzaklık; road() ızgara yüzünden REACH'te kesilir. */
  const streetGap = (x,z) => streets.reduce((best,s) => s.segs.reduce((b,q) => {
    const t = Math.max(0, Math.min(1, ((x-q.ax)*q.dx + (z-q.az)*q.dz)/q.l));
    return Math.min(b, Math.hypot(x-q.ax-t*q.dx, z-q.az-t*q.dz) - q.w);
  }, best), Infinity);

  /** Noktanın başka bir yola uzaklığı (kavşakta 0) ve o yolun yarı eni. */
  function gap(x,z,own) {
    const { segs, links } = near(x,z);
    let best = REACH, w = 0;
    const take = (d,o) => { if (d < best) { best = d; w = o.w; } };
    for (const s of segs) if (s.street !== own) {
      const t = Math.max(0, Math.min(1, ((x-s.ax)*s.dx + (z-s.az)*s.dz)/s.l));
      take(Math.hypot(x-s.ax-t*s.dx, z-s.az-t*s.dz) - s.w, s);
    }
    for (const l of links) {
      const [t,off] = l.across ? [x, z-roadZ(l.k,x)] : [z, x-roadX(l.k,z)];
      take(Math.hypot(Math.max(0, l.lo-t, t-l.hi), off) - l.w, l);
    }
    return [Math.max(0,best), w];
  }
  // Geniş sokaklarda şerit, bir kısmında eksi yerine artı işaretle yaya geçidi de çizilir.
  for (const s of streets) {
    const mark = s.w < 3 ? 0 : s.w === BOULEVARD || rnd() < .55 ? 1 : -1;
    for (const q of s.segs) { q.g0 = mark*gap(q.ax,q.az,s.id)[0]; q.g1 = mark*gap(q.ax+q.dx,q.az+q.dz,s.id)[0]; }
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
  function build(x, z, rot, style, y, more) {
    const s = { kind:WIDE[style]<20?'yard':'block', style, x, z, w:WIDE[style], d:DEEP[style], rot, open:true, y, variant:rnd(), ...more };
    if (own.hurt!==undefined && s.model===undefined) s.hurt = rnd() < own.hurt; // kalıp yıkık mı sağlam mı (city.js looks)
    if (own.garden && style===4) s.garden = true;
    s.n = sites.filter(o=>o.style===style && o.hurt===s.hurt).length;
    if (!fits(s)) return null;
    sites.push(s); store('sites', s, x, z, x, z, 15);
    return s;
  }
  const props = [], trees = [];
  /** Adanın bükülmüş çevresi. */
  const ring = b => b.ring ??= b.p.flatMap((a,k) => { const q = b.p[(k+1)%b.p.length]; return [0,1,2,3].map(n => warp([mix(a[0],q[0],n/4),mix(a[1],q[1],n/4)])); });
  /** Avlu ve park ağacı: yoldan, duvardan ve öteki ağaçtan uzakta. */
  function plant([x,z], block, on) {
    if (!on || !encloses(ring(block),x,z) || road(x,z) < 2.4) return;
    if (near(x,z).sites.some(s => boxDistance(s,x,z) < 2.4) || trees.some(([a,b]) => Math.hypot(a-x,b-z) < 5) || props.some(o => Math.hypot(o.x-x,o.z-z) < 6)) return;
    trees.push([x,z]);
  }
  /** Meydanın eşyası: ray ve vagon, depo tankı, anıt ya da tahliye otobüsleri. Parçalar wreckage.js içinde yerleşir. */
  function furnish(block, cx, cz, u, v, y) {
    let rot = Math.atan2(-v,u);
    const at = (a,b) => [cx+u*a-v*b, cz+v*a+u*b];
    const set = (kind, a, b, turn = 0, more) => { const [x,z] = at(a,b); if (encloses(ring(block),x,z) && road(x,z) > 3.4) props.push({ kind, x, z, rot:rot+turn, ...more }); };
    const model = { rail:0, parade:1 }[own.square];
    // Anıt yapı hangi yana sığarsa meydan o yana döner.
    if (model !== undefined) search: for (let n=0; n<4; n++) {
      for (const back of [-15,-18,-12,-21,-9,-6]) for (const a of [0,6,-6,12,-12,18,-18]) if (build(...at(a,back), rot, 7, y, { model })) break search;
      [u,v] = [-v,u]; rot = Math.atan2(-v,u);
    }
    if (own.square === 'rail' || own.square === 'depot') for (const [b,cars] of own.square === 'rail' ? [[7.5,[-20,-10.5,11]],[12.5,[-12,3,12.5]]] : [[11,[-14,-4,14]]]) {
      for (let a=-28; a<=28; a+=8) set('rails', a, b);
      cars.forEach((a,n) => set(n===1 && b>12 ? 'tipcar' : 'wagon', a+range(-1,1), b, n===2 ? .06 : 0, { over:true }));
    }
    if (own.square === 'rail') for (const a of [-14,-4,6,16]) set('canopy', a, 3.2);
    if (own.square === 'depot') for (const a of [-17,-9,-1]) for (const b of [-13,-4]) set('tank_farm', a, b);
    if (own.square === 'depot') for (const a of [8,14,20]) for (const b of [-14,-9,-4]) if (rnd() < .7) set(pick(['crates','heap','crates']), a, b, range(-.3,.3));
    if (own.square === 'parade') {
      set('statue', 0, 5);
      for (const [a,b,turn] of [[-9,3,1.5],[9,4,1.6],[-4,12,.1],[5,12.6,-.1],[-15,10,.8],[16,11,-.7]]) set(rnd()<.5?'bags':'barrier', a, b, turn);
      for (const a of [-20,-10,10,20]) for (const b of [-1,17]) plant(at(a,b), block, true);
    }
    if (own.square === 'muster') { // toplanma yeri: bekleyen otobüsler, geride kalan eşya
      for (const [a,b,turn] of [[-15,-8,.05],[-4,-9,-.04],[8,-7,.12],[-9,2,.02],[13,3,-.3]]) set('bus', a, b, turn);
      for (let n=0; n<16; n++) set(pick(['junk','crates','crate','open']), range(-24,24), range(6,20), range(0,6));
      set('aid', 0, 6); set('booth', -20, 7);
    }
  }
  // Bulvara bitişik, başlangıca yakın bir ada pazar meydanı olur.
  for (const [a,b] of own.squares) {
    const x = rx+Math.sign(a)*BANK+a, z = axis+b;
    const away = b => { const [a,c] = middle(b.p); return Math.hypot(a-x,c-z) - (own.square==='market' ? 0 : 7*Math.min(...extent(b.p,...longest(b.p)))); }; // eşyalı meydan geniş ada ister
    squares.add(blocks.reduce((a,b) => away(b) < away(a) ? b : a));
  }
  for (const block of blocks) {
    const [mx,mz] = middle(block.p), [cx,cz] = warp([mx,mz]), y = level(cx,cz), [u,v] = longest(block.p);
    if (squares.has(block) && own.square !== 'market') { furnish(block, cx, cz, u, v, y); continue; }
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
        do style = s<8 && rnd()<.75 ? own.corner : pick(block.widths[k] === BOULEVARD ? own.avenue : central ? own.inner : own.outer); while (style === last);
        const half = WIDE[style]/2;
        if (s + 2*half > length) break;
        const [x,z] = at(s+half), [px,pz] = at(s+half-1), [qx,qz] = at(s+half+1), l = Math.hypot(qx-px,qz-pz);
        let nx = -(qz-pz)/l, nz = (qx-px)/l;
        if ((cx-x)*nx + (cz-z)*nz < 0) { nx = -nx; nz = -nz; }
        const off = block.widths[k] + PAVEMENT + DEEP[style]/2;
        if (build(x+nx*off, z+nz*off, Math.atan2(-nx,-nz), style, y)) {
          last = style; s += 2*half + (rnd()<own.tight ? .5 : range(...own.gap));
        } else s += 2;
      }
    });
    // Avlu yapıları
    for (let n=0; n<own.yards; n++) {
      const p = [mx+range(-26,26), mz+range(-26,26)];
      if (!within(block.p,...p)) continue;
      const [x,z] = warp(p);
      if (road(x,z) < REACH) continue;
      build(x, z, Math.atan2(-v,u) + (rnd()<.5?0:Math.PI), pick(own.yard), y);
    }
    for (let n=0; n<own.trees*4; n++) plant(warp([mx+range(-34,34), mz+range(-34,34)]), block, n%4===0);
  }

  // --- Direkler kaldırımın yol kenarında. Komşu parçadaki eşine giden tel için ikisi de burada bilinir.
  const poles = new Map();
  function pole(p, side, kind) {
    const off = side*(p.w+.55), x = p.x-p.tz*off, z = p.z+p.tx*off;
    if (road(x,z) < .4) return null;
    for (const s of near(x,z).sites) {
      if (boxDistance(s,x,z) < .5) return null;
      for (const k of [-1,1]) { const [a,b] = place(s,0,k*(s.d/2+1)); if (Math.hypot(a-x,b-z) < 1.4) return null; }
    }
    const o = { x, z, tx:p.tx, tz:p.tz, w:p.w, side, kind, street:p.street, down:rnd() < (kind==='lamp' ? .16 : .1) };
    into(poles, key(cell(x),cell(z)), o);
    return o;
  }
  for (const s of streets) {
    const count = s.stations.length-1, shift = rnd()<.5 ? -1 : 1, last = {};
    for (let n=5; n<count-1; n+=9) for (const side of s.w === BOULEVARD ? [-1,1] : [shift]) {
      const o = pole(s.stations[n], side, 'lamp');
      if (!o) continue;
      const q = last[side];
      if (q && n-q.n < 20) o.prev = { x:q.o.x, z:q.o.z, down:q.o.down };
      last[side] = { o, n };
    }
    // Kavşağa giren her kolun sağında ışık ya da tabela
    if (s.w < 3) continue;
    const gaps = s.stations.map(p => gap(p.x,p.z,s.id));
    for (let n=1; n<count; n++) for (const dir of [-1,1]) {
      const [g,w] = gaps[n];
      if (g < .8 || g >= 2.8 || gaps[n+dir][0] >= g) continue;
      const lit = w > 3 && s.w > 3.2;
      if (lit || rnd() < .6) pole(s.stations[n], dir, lit ? 'signal' : 'sign');
    }
  }

  // --- Zemin kaplaması 8 m'lik düğümlerden yumuşatılır; kaldırım sokağın gerçek kenarını izler.
  const bays = blocks.map(b => ({ p:ring(b), floor:squares.has(b) ? PLAZA : rnd() < .3 ? .78 : YARD }));
  const floors = Float32Array.from({length:nx*nz}, (_,n) => {
    const x = x0+(n%nx-2)*GRID, z = z0+(Math.floor(n/nx)-2)*GRID;
    if (Math.abs(x-rx) < BANK+2) return Math.min(z-z0,z1-z) > 24 ? PLAZA : 0;
    if (!inTown(x,z)) return YARD*(1-ease(-1,9,streetGap(x,z)+7*(noise(x,z,17,66)-.5))); // kaplama dışarıda parça parça toprağa karışır
    return bays.find(b => encloses(b.p,x,z))?.floor ?? YARD;
  });
  /** Zemin shader'ının okuduğu [sokağa dik uzaklık, sokak boyu, kaplama, kavşağa uzaklık]. */
  function paving(x,z) {
    const { segs, links } = near(x,z), u = (x-x0)/GRID+2, v = (z-z0)/GRID+2, i = Math.floor(u), j = Math.floor(v), n = j*nx+i;
    let best = REACH, cross = 0, along = 0, mouth = 0;
    for (const s of segs) {
      const t = Math.max(0, Math.min(1, ((x-s.ax)*s.dx + (z-s.az)*s.dz)/s.l));
      const a = x-s.ax-t*s.dx, b = z-s.az-t*s.dz, d = Math.sqrt(a*a + b*b) - s.w;
      if (d >= best) continue;
      best = d; cross = (b*s.dx - a*s.dz)/Math.sqrt(s.l); along = s.at + t*s.len; mouth = mix(s.g0,s.g1,t);
    }
    for (const l of links) {
      const [t,off] = l.across ? [x, z-roadZ(l.k,x)] : [z, x-roadX(l.k,z)];
      const d = Math.hypot(Math.max(0, l.lo-t, t-l.hi), off) - l.w;
      if (d < best) { best = d; cross = off; along = t; mouth = 0; }
    }
    let floor = mix(mix(floors[n]??0,floors[n+1]??0,u-i), mix(floors[n+nx]??0,floors[n+nx+1]??0,u-i), v-j);
    floor = Math.max(floor, Math.min(1,2.4*floor)*(1-ease(PAVEMENT-.4,PAVEMENT+.6,best)));
    return [cross, along, floor, mouth];
  }

  // --- Kentin dış yanı: çevre sokağına bakan bahçeli evler, ardında seyrelen tek tük yapı. Komşu parçanın zeminini değiştirmez.
  const inland = s => corners(s).every(([x,z]) => x>x0+5.6 && x<x1-5.6 && z>z0+5.6 && z<z1-5.6 && !inTown(x,z));
  function cottage(x, z, rot, style) {
    const s = { x, z, rot, w:WIDE[style], d:DEEP[style] };
    if (!inland(s) || [...poles.values()].flat().some(o => Math.abs(o.x-x)<12 && Math.abs(o.z-z)<12 && Math.hypot(...[0,1].map(k => place(s,0,s.d/2+1)[k]-[o.x,o.z][k])) < 1.6)) return null;
    return build(x, z, rot, style, level(x,z), { edge:true, garden:style===4 });
  }
  for (const p of bent) for (let n=0, wait=range(2,10); n<p.length; n++) {
    const [ax,az] = p[n], [bx,bz] = p[(n+1)%p.length], l = Math.hypot(bx-ax,bz-az), k = inTown((ax+bx)/2-(bz-az)/l*3,(az+bz)/2+(bx-ax)/l*3) ? 1 : -1;
    if (Math.min(Math.abs(ax-rx),Math.abs(bx-rx)) < BANK+6) continue;
    for (; wait<l; wait+=2) {
      const style = pick(own.outside), off = 3.3+PAVEMENT+range(1.4,4.4)+DEEP[style]/2, nx = (bz-az)/l*k, nz = -(bx-ax)/l*k; // dışarı bakan normal
      if (cottage(ax+(bx-ax)*wait/l+nx*off, az+(bz-az)*wait/l+nz*off, Math.atan2(-nx,-nz)+range(-.09,.09), style)) wait += WIDE[style]+range(3,13)-2;
    }
    wait -= l;
  }
  for (let n=0; n<70; n++) {
    const x = range(x0,x1), z = range(z0,z1);
    if (!inTown(x,z) && streetGap(x,z) > 14) cottage(x, z, range(-3.14,3.14), pick(own.outside));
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

  const woods = new Map();
  for (const [x,z] of trees) into(woods, key(cell(x),cell(z)), { x, z });

  function surface(x,z) {
    const t = ease(3, 24, Math.min(x-x0, x1-x, z-z0, z1-z)), r = road(x,z);
    let h = level(x,z), pad = 0, sum = 0, total = 0, floor;
    // Kuzeyden ve güneyden gelen kır yolu topraktır, çevre sokağına varınca asfalta karışır.
    const lane = near(x,z).links.find(l => !l.across), dirt = lane ? (1-ease(lane.w,lane.w+3,Math.abs(x-roadX(lane.k,z))))*ease(2,10,Math.abs(z-lane.end)) : 0;
    for (const s of near(x,z).sites) {
      const edge = boxDistance(s,x,z), k = 1-ease(1.5,3.2,edge);
      if (edge <= 1e-6) floor = s.y;
      if (!k) continue;
      const w = k/(Math.max(0,edge)+.01)**2;
      pad = Math.max(pad,k); sum += w*s.y; total += w;
    }
    h += ((noise(x,z,20,10)-.5)*1.35 + (noise(x,z,5,11)-.5)*.34) * ease(0,5,r) * mix(1,.3,t);
    if (total) h = floor ?? mix(h, sum/total, pad);
    h -= .13*(1-ease(-.55,.45,r))*t; // yol kaldırımdan bir bordür alçak
    return { ...carve(river, x, z, h), road:r, pad, cut:0, town:t, dirt };
  }
  // Oyun, köprüden kırk metre içeride ve köprüye dönük başlar.
  const main = streets.find(s => s.line).line.toSorted((a,b) => a[0]-b[0]), first = main.findIndex(p => p[0] > rx-BANK-40);
  const [sx,sz] = main[first], [ex,ez] = main[first+8];
  return {
    sites, blocks, streets, props, character:own, rx, x0, x1, z0, z1, surface, road, paving, inTown,
    start: { x:sx, z:sz, yaw:Math.atan2(ex-sx, sz-ez) },
    label(i,j) {
      if (stalls.has(key(i,j))) return 'Pazar meydanı';
      if (Math.abs(i-river) < 2 && Math.abs(j-hub) < 2) return own.air?.[0] ?? 'Şehir merkezi';
      return j<hub ? 'Kuzey mahallesi' : j>hub ? 'Güney mahallesi' : i<river ? 'Batı mahallesi' : 'Doğu mahallesi';
    },
    chunk(i,j) {
      const id = key(i,j), get = map => map.get(id) ?? [];
      return { sites:get(owned), around:get(around), roads:get(roads), stations:get(stations), stalls:get(stalls), poles:get(poles), trees:get(woods), lit:own.lit, edge:road, paving, fringe:!inTown(i*SIZE,j*SIZE) && i!==river };
    },
  };
}
