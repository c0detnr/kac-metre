// Asker haritası: sağ altta bakışa göre dönen yıpranmış kâğıt; M ile bütünü açılır. Zemin bir kez çizilir.
const PX = 7, PAD = 14; // taban çizimi: metre başına piksel, sınırın dışındaki kâğıt payı (m)
const RANGE = 45, SIZE = 172; // küçük haritada görülen yarıçap (m) ve kenar (px)
const FADE = 3; // düşman işaretinin ömrü (sn)
const STEP = 1 / 30;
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

function drawBase({ bounds: { x0, x1, z0, z1 }, chart }) {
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
  const path = (line) => { g.beginPath(); line.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); };
  const stroke = (line, width, color) => { path(line); g.lineWidth = width; g.strokeStyle = color; g.stroke(); };
  const box = ({ x, z, rot, w, d }, fn) => { g.save(); g.translate(x, z); g.rotate(-rot); fn(w, d); g.restore(); };

  g.globalAlpha = 0.16; for (let k = Math.ceil((x0 - PAD) / 20) * 20; k <= x1 + PAD; k += 20) stroke([[k, z0 - PAD], [k, z1 + PAD]], 0.16, INK.line);
  for (let k = Math.ceil((z0 - PAD) / 20) * 20; k <= z1 + PAD; k += 20) stroke([[x0 - PAD, k], [x1 + PAD, k]], 0.16, INK.line);
  g.globalAlpha = 1;
  stroke(chart.river.line, chart.river.half * 2 + 1.4, INK.shore); stroke(chart.river.line, chart.river.half * 2, INK.water);
  g.setLineDash([1.6, 1.6]); stroke(chart.lane, 0.8, INK.road); g.setLineDash([]);
  for (const [line, half] of chart.roads) stroke(line, half * 2, INK.road);
  for (const b of [chart.bridge, chart.ford]) box(b, (w, d) => { g.fillStyle = INK.road; g.fillRect(-w / 2, -d / 2, w, d); g.fillStyle = INK.line; g.fillRect(-w / 2, -d / 2, w, 0.5); g.fillRect(-w / 2, d / 2 - 0.5, w, 0.5); });
  stroke(chart.trench, 2.2, INK.line); g.setLineDash([0.4, 1.3]); stroke(chart.trench, 3.6, INK.line); g.setLineDash([]);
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

/** view: { x, z, yaw, allies: [{x,z}], shells: [{x,z,heard}], drone: {x,z} | null } */
export function createChart(root, map) {
  const box = document.createElement('div'), canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  box.className = 'chart'; box.append(canvas); root.append(box);
  const base = drawBase(map), marks = createMarks(), { x0, x1, z0, z1 } = map.bounds;
  let big = false, wait = 0, time = 0, size = 0, tall = 0;

  function resize() {
    const wide = x1 - x0 + PAD * 2, high = z1 - z0 + PAD * 2, k = Math.min(innerWidth * 0.8 / wide, innerHeight * 0.8 / high), dpr = Math.min(devicePixelRatio, 2);
    size = big ? Math.round(wide * k) : SIZE; tall = big ? Math.round(high * k) : SIZE;
    canvas.width = size * dpr; canvas.height = tall * dpr; canvas.style.width = `${size}px`; canvas.style.height = `${tall}px`;
    box.classList.toggle('big', big); wait = 0;
  }

  function draw(view) {
    const scale = big ? size / (x1 - x0 + PAD * 2) : size / 2 / RANGE, turn = big ? 0 : -view.yaw, dpr = canvas.width / size;
    const mx = big ? (x0 + x1) / 2 : view.x, mz = big ? (z0 + z1) / 2 : view.z, sin = Math.sin(turn), cos = Math.cos(turn), half = size / 2, mid = tall / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = INK.paper; g.fillRect(0, 0, size, tall);
    g.save(); g.translate(half, mid); g.rotate(turn); g.scale(scale / PX, scale / PX);
    g.drawImage(base, (x0 - PAD - mx) * PX, (z0 - PAD - mz) * PX); g.restore();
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
    g.fillStyle = INK.ally;
    for (const a of view.allies) at(a.x, a.z, false, () => { g.beginPath(); g.arc(0, 0, 2.6 * zoom, 0, 7); g.fill(); });
    g.strokeStyle = INK.foe; g.lineWidth = 2.1 * zoom;
    marks.each((x, z, k) => at(x, z, true, () => { const r = 3.7 * zoom; g.globalAlpha = k; g.beginPath(); g.moveTo(-r, -r * 0.8); g.lineTo(r, r); g.moveTo(r * 0.9, -r); g.lineTo(-r, r * 0.9); g.stroke(); }));
    g.strokeStyle = g.fillStyle = INK.danger; g.lineWidth = 1.6 * zoom;
    for (const s of view.shells) if (s.heard) at(s.x, s.z, true, () => { g.globalAlpha = 0.55 + 0.45 * Math.sin(time * 22); g.beginPath(); g.arc(0, 0, 4 * scale / 1.9, 0, 7); g.stroke(); });
    if (view.drone) at(view.drone.x, view.drone.z, true, () => { const r = 4.4 * zoom; g.beginPath(); g.moveTo(0, r); g.lineTo(-r, -r * 0.8); g.lineTo(r, -r * 0.8); g.fill(); });
    at(view.x, view.z, true, () => { // oyuncu: bakışa dönük ok
      g.rotate(big ? view.yaw : 0); const r = 5.6 * zoom;
      g.fillStyle = INK.me; g.strokeStyle = '#0c0c0a'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.68, r * 0.8); g.lineTo(0, r * 0.38); g.lineTo(-r * 0.68, r * 0.8); g.closePath(); g.stroke(); g.fill();
    });
    const nx = Math.sin(turn), nz = -Math.cos(turn), k = big ? mid - 14 : (half - 12) / Math.max(Math.abs(nx), Math.abs(nz)); // kuzey
    g.fillStyle = INK.me; g.globalAlpha = 0.85; g.font = `600 ${11 * zoom}px Spectral, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('K', half + nx * k, mid + nz * k); g.globalAlpha = 1;
  }

  resize(); addEventListener('resize', resize);
  return {
    marks,
    toggle() { big = !big; resize(); },
    get big() { return big; },
    show(on) { box.classList.toggle('on', on); root.classList.toggle('charted', on && !big); if (!on && big) this.toggle(); },
    update(dt, view) { time += dt; marks.update(dt); if ((wait -= dt) > 0) return; wait = STEP; draw(view); },
  };
}
