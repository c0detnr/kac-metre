// Asker haritası: sağ altta bakışa göre dönen yıpranmış kâğıt. M ile bölge açılır.
import { cell, SIZE as TILE } from './geography.js';
const PX = 7, PAD = 14; // taban çizimi: metre başına piksel, sınırın dışındaki kâğıt payı (m)
const RANGE = 45, SIZE = 172; // küçük haritada görülen yarıçap (m) ve kenar (px)
const FADE = 3; // düşman işaretinin ömrü (sn)
const STEP = 1 / 30;
const AIR = { cells: 10, px: 1, size: 330, range: 250 }; // uçaktan bakılan harita: parça, piksel/m, kenar (px), görülen yarıçap (m)
const TINT = { city: '#6d5a4a', river: '#3c5358', town: '#7a6238', station: '#55506a', works: '#7a4a35', pine: '#36492f', farm: '#75743c', trench: '#5b4f3f' };
const INK = { paper: '#4a4735', stain: '30,26,18', water: '#20282a', shore: '#15191a', road: '#6b6550', house: '#201e18', roof: '#35322a', line: '#1a1812', me: '#e9e3d0', ally: '#8fa9b4', foe: '#b8402e', danger: '#d98a4e' };

/** Düşman işareti: ateş edince ya da görülünce son yerinde yanar, sonra silinir. */
export function createMarks(life = FADE) {
  const marks = new Map();
  return {
    spot(e) { const m = marks.get(e) ?? {}; m.x = e.x; m.z = e.z; m.left = life; marks.set(e, m); },
    update(dt) { for (const [e, m] of marks) if (e.dead || (m.left -= dt) <= 0) marks.delete(e); },
    each(fn) { for (const m of marks.values()) fn(m.x, m.z, Math.min(1, m.left / (life * 0.6))); },
    get size() { return marks.size; },
    clear() { marks.clear(); },
  };
}

function district(world,i,j,n=3) {
  const chart = { tints:[], rivers:[], roads:[], rails:[], crossings:[], trenches:[], sites:[], labels:[] };
  for (let b=j-n;b<=j+n;b++) for (let a=i-n;a<=i+n;a++) {
    const p = world.plan(a,b);
    if (n>3) chart.tints.push([p.x,p.z,TINT[p.type]]);
    if (p.river) { chart.rivers.push({line:p.river,half:p.half(p.z)}); if (p.crossing) chart.crossings.push(p.crossing); }
    chart.roads.push(...p.roads); chart.sites.push(...p.sites); chart.rails.push(...p.rails);
    if (p.trench.length) chart.trenches.push(p.trench);
    const name = world.label(a,b); // yan yana aynı adı bir kez yaz
    if (world.label(a-1,b)!==name && (!p.city || world.label(a,b-1)!==name)) chart.labels.push([p.x,p.z,name]);
  }
  return { chart, bounds:{x0:(i-n)*TILE, x1:(i+n)*TILE, z0:(j-n)*TILE,z1:(j+n)*TILE} };
}
function drawBase({ bounds: { x0, x1, z0, z1 }, chart }, PX=7) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = (x1 - x0 + PAD * 2) * PX; c.height = (z1 - z0 + PAD * 2) * PX;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = INK.paper; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 90; i++) { // çamur ve nem lekesi
    const x = rnd() * c.width, y = rnd() * c.height, r = 30 + rnd() * 150, k = g.createRadialGradient(x, y, 0, x, y, r);
    k.addColorStop(0, `rgba(${INK.stain},${0.05 + rnd() * 0.13})`); k.addColorStop(1, `rgba(${INK.stain},0)`);
    g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.setTransform(PX, 0, 0, PX, (PAD - x0) * PX, (PAD - z0) * PX); // buradan sonrası metre
  g.lineCap = g.lineJoin = 'round';
  g.globalAlpha = .55; for (const [x,z,color] of chart.tints ?? []) { g.fillStyle = color; g.fillRect(x-TILE/2,z-TILE/2,TILE,TILE); } g.globalAlpha = 1;
  const path = (line) => { g.beginPath(); line.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); };
  const stroke = (line, width, color) => { path(line); g.lineWidth = width; g.strokeStyle = color; g.stroke(); };
  const box = ({ x, z, rot, w, d }, fn) => { g.save(); g.translate(x, z); g.rotate(-rot); fn(w, d); g.restore(); };

  g.globalAlpha = 0.16; for (let k = Math.ceil((x0 - PAD) / 20) * 20; k <= x1 + PAD; k += 20) stroke([[k, z0 - PAD], [k, z1 + PAD]], 0.16, INK.line);
  for (let k = Math.ceil((z0 - PAD) / 20) * 20; k <= z1 + PAD; k += 20) stroke([[x0 - PAD, k], [x1 + PAD, k]], 0.16, INK.line);
  g.globalAlpha = 1;
  for (const river of chart.rivers ?? [chart.river]) {
    stroke(river.line, river.half * 2 + 1.4, INK.shore); stroke(river.line, river.half * 2, INK.water);
  }
  if (chart.lane) { g.setLineDash([1.6, 1.6]); stroke(chart.lane, 0.8, INK.road); g.setLineDash([]); }
  for (const [line, half] of chart.roads) stroke(line, half * 2, INK.road);
  for (const b of chart.crossings ?? [chart.bridge, chart.ford]) box(b, (w, d) => {
    if (b.bridge===false) {
      g.setLineDash([1,1.5]); stroke([[-w/2,0],[w/2,0]],d,INK.water); g.setLineDash([]); return;
    }
    g.fillStyle = INK.road; g.fillRect(-w / 2, -d / 2, w, d); g.fillStyle = INK.line; g.fillRect(-w / 2, -d / 2, w, 0.5); g.fillRect(-w / 2, d / 2 - 0.5, w, 0.5);
  });
  for (const line of [...(chart.trenches ?? [chart.trench]), ...chart.rails ?? []]) {
    stroke(line, 1.3, INK.line); g.setLineDash([0.4, 1.3]); stroke(line, 3.6, INK.line); g.setLineDash([]);
  }
  for (const s of chart.sites) box(s, (w, d) => {
    g.fillStyle = s.open ? INK.roof : INK.house; g.fillRect(-w / 2, -d / 2, w, d);
    g.lineWidth = 0.5; g.strokeStyle = INK.line; g.strokeRect(-w / 2, -d / 2, w, d);
    if (!s.open) return;
    g.beginPath(); g.rect(-w / 2, -d / 2, w, d); g.clip(); // girilen bina taranır
    g.lineWidth = 0.22; g.beginPath(); for (let k = -w; k < w; k += 1.5) { g.moveTo(k, -d); g.lineTo(k + d * 2, d); } g.stroke();
  });
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineWidth = 2; for (const k of [0.34, 0.67]) for (const [dark, off] of [['#0004', 0], ['#fff1', 2]]) { // kat izleri
    g.strokeStyle = dark; g.beginPath(); g.moveTo(c.width * k + off, 0); g.lineTo(c.width * k + off, c.height); g.moveTo(0, c.height * k + off); g.lineTo(c.width, c.height * k + off); g.stroke();
  }
  return c;
}

/** view: { x, z, yaw, tanks: [{x,z,yaw}], near: en yakın tank, allies: [{x,z}], shells: [{x,z,heard}], drones: [{x,z}] } */
export function createChart(root, map) {
  const box = document.createElement('div'), canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  box.className = 'chart'; box.append(canvas); root.append(box);
  const marks = createMarks(), ink = map.world ? 3 : PX;
  let { x0, x1, z0, z1 } = map.bounds, base, page, seed;
  let air = null; // uçaktayken geniş harita: bir kez çizilir
  function center(x,z) {
    if (air && Math.max(Math.abs(x-(x0+x1)/2),Math.abs(z-(z0+z1)/2)) < (AIR.cells+.5)*TILE-AIR.range) return;
    if (air) return spread(x,z);
    if (base && (!map.world || (map.seed===seed && cell(x)===cell((x0+x1)/2) && cell(z)===cell((z0+z1)/2)))) return;
    page = map.world ? district(map.world,cell(x),cell(z)) : map;
    ({ x0, x1, z0, z1 } = page.bounds);
    seed = map.seed; base = drawBase(page,ink);
  }
  function spread(x,z) { air = page = district(map.world,cell(x),cell(z),AIR.cells); ({ x0, x1, z0, z1 } = air.bounds); base = drawBase(air,AIR.px); }
  center(map.start.x,map.start.z);
  let big = false, wait = 0, time = 0, size = 0, tall = 0;

  function resize() {
    const wide = x1 - x0 + PAD * 2, high = z1 - z0 + PAD * 2, k = Math.min(innerWidth * 0.8 / wide, innerHeight * 0.8 / high), dpr = Math.min(devicePixelRatio, 2);
    size = air ? AIR.size : big ? Math.round(wide * k) : SIZE; tall = air ? AIR.size : big ? Math.round(high * k) : SIZE;
    canvas.width = size * dpr; canvas.height = tall * dpr; canvas.style.width = `${size}px`; canvas.style.height = `${tall}px`;
    box.classList.toggle('big', big); wait = 0;
  }

  function draw(view) {
    center(view.x,view.z);
    const px = air ? AIR.px : ink, scale = air ? size / 2 / AIR.range : big ? size / (map.world ? TILE*5 : x1 - x0 + PAD * 2) : size / 2 / RANGE, turn = big || air ? 0 : -view.yaw, dpr = canvas.width / size;
    const mx = big && !map.world ? (x0 + x1) / 2 : view.x, mz = big && !map.world ? (z0 + z1) / 2 : view.z, sin = Math.sin(turn), cos = Math.cos(turn), half = size / 2, mid = tall / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = INK.paper; g.fillRect(0, 0, size, tall);
    g.save(); g.translate(half, mid); g.rotate(turn); g.scale(scale / px, scale / px);
    g.drawImage(base, (x0 - PAD - mx) * px, (z0 - PAD - mz) * px); g.restore();
    if ((big || air) && map.world) {
      const taken = [];
      g.textAlign='center'; g.font='italic 12px Georgia, serif'; g.lineWidth=2.5;
      g.strokeStyle='#26251e'; g.fillStyle='#d0c4a3';
      for (const [x,z,label] of page.chart.labels) {
        const u=half+(x-mx)*scale, v=mid+(z-mz-9)*scale;
        if (u<40 || u>size-40 || v<20 || v>tall-15) continue;
        if (air && taken.some(([a,b]) => Math.abs(a-u)<78 && Math.abs(b-v)<17)) continue;
        taken.push([u,v]);
        g.strokeText(label,u,v); g.fillText(label,u,v);
      }
    }
    /** Dünya noktasında çizer; pin: çerçeve dışındaysa kenara oturur. */
    const at = (x, z, pin, fn) => {
      const dx = (x - mx) * scale, dz = (z - mz) * scale;
      let px = dx * cos - dz * sin, py = dx * sin + dz * cos;
      const out = Math.max(Math.abs(px) / (half - 9), Math.abs(py) / (mid - 9));
      if (out > 1) { if (!pin) return; px /= out; py /= out; }
      g.save(); g.translate(half + px, mid + py); fn(); g.restore();
    };
    g.lineCap = 'round';
    const zoom = big ? 1.5 : 1;
    if (view.reach) at(view.reach.x, view.reach.z, false, () => { g.strokeStyle = INK.me; g.lineWidth = 1.6; g.setLineDash([5, 4]); g.beginPath(); g.arc(0, 0, view.reach.r * scale, 0, 7); g.stroke(); g.setLineDash([]); });
    if (view.landing) at(view.landing.x, view.landing.z, true, () => { g.strokeStyle = INK.me; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-6, -6); g.lineTo(6, 6); g.moveTo(6, -6); g.lineTo(-6, 6); g.stroke(); });
    g.fillStyle = INK.me; g.strokeStyle = '#0c0c0a'; g.lineWidth = 1.2; // tanklar: en yakını çerçevenin kenarında da görünür
    for (const t of view.tanks ?? []) at(t.x, t.z, t === view.near, () => {
      const r = 5 * zoom; g.rotate(turn + t.yaw);
      g.beginPath(); g.rect(-r * 0.62, -r * 0.8, r * 1.24, r * 1.8); g.rect(-r * 0.14, -r * 1.9, r * 0.28, r * 1.1); g.stroke(); g.fill();
    });
    g.fillStyle = INK.ally;
    for (const a of view.allies) at(a.x, a.z, false, () => { g.beginPath(); g.arc(0, 0, 2.6 * zoom, 0, 7); g.fill(); });
    g.strokeStyle = INK.foe; g.lineWidth = 2.1 * zoom;
    marks.each((x, z, k) => at(x, z, true, () => { const r = 3.7 * zoom; g.globalAlpha = k; g.beginPath(); g.moveTo(-r, -r * 0.8); g.lineTo(r, r); g.moveTo(r * 0.9, -r); g.lineTo(-r, r * 0.9); g.stroke(); }));
    g.strokeStyle = g.fillStyle = INK.danger; g.lineWidth = 1.6 * zoom;
    for (const s of view.shells) if (s.heard) at(s.x, s.z, true, () => { g.globalAlpha = 0.55 + 0.45 * Math.sin(time * 22); g.beginPath(); g.arc(0, 0, 4 * scale / 1.9, 0, 7); g.stroke(); });
    for (const d of view.drones) at(d.x, d.z, true, () => { const r = 4.4 * zoom; g.beginPath(); g.moveTo(0, r); g.lineTo(-r, -r * 0.8); g.lineTo(r, -r * 0.8); g.fill(); });
    at(view.x, view.z, true, () => { // oyuncu: bakışa dönük ok
      g.rotate(big || air ? view.yaw : 0); const r = 5.6 * zoom;
      g.fillStyle = INK.me; g.strokeStyle = '#0c0c0a'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.68, r * 0.8); g.lineTo(0, r * 0.38); g.lineTo(-r * 0.68, r * 0.8); g.closePath(); g.stroke(); g.fill();
    });
    const nx = Math.sin(turn), nz = -Math.cos(turn), k = big || air ? mid - 14 : (half - 12) / Math.max(Math.abs(nx), Math.abs(nz)); // kuzey
    g.fillStyle = INK.me; g.globalAlpha = 0.85; g.font = `600 ${11 * zoom}px Spectral, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', half + nx * k, mid + nz * k); g.globalAlpha = 1;
  }

  resize(); addEventListener('resize', resize);
  return {
    marks,
    toggle() { if (air) return; big = !big; resize(); },
    /** Uçakta ve paraşütte: bölge renkleri ve adlarıyla geniş harita. */
    wide(on, x, z) {
      if (on === !!air || !map.world) return;
      if (on) { big = false; spread(x,z); }
      else air = base = null;
      resize();
    },
    get big() { return big; },
    show(on) { box.classList.toggle('on', on); if (!on && big) this.toggle(); },
    update(dt, view) { time += dt; marks.update(dt); if ((wait -= dt) > 0) return; wait = STEP; draw(view); },
  };
}
