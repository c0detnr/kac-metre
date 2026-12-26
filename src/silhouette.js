// Silah listesindeki siluetler: oyundaki modelin yandan izdüşümü.
import { Mesher, RIFLES, buildDrone, buildRifle } from './rifle.js';

const W = 96, H = 34, SHARP = 2; // kutu (px) ve ekran yoğunluğu payı

/** kind: RIFLES anahtarı ya da 'drone'. Beyaz çizilir, rengi CSS kısar. */
export function drawSilhouette(kind) {
  const m = new Mesher(), drone = kind === 'drone';
  if (drone) buildDrone(m, 0); else buildRifle(m, kind, 0, [{ bone: 0, at: RIFLES[kind].mag }]);
  // Dron yandan ince bir çizgi kalır; üstten bakılır
  const pts = [], tilt = drone ? 1 : 0;
  for (let i = 0; i < m.pos.length; i += 3) pts.push([m.pos[i], -m.pos[i + 1] * Math.cos(tilt) + m.pos[i + 2] * Math.sin(tilt)]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  canvas.width = W * SHARP; canvas.height = H * SHARP;
  const k = Math.min(canvas.width / (x1 - x0), canvas.height / (y1 - y0));
  g.translate(canvas.width / 2, canvas.height / 2); g.scale(k, k); g.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i < m.idx.length; i += 3) {
    let [a, b, c] = [pts[m.idx[i]], pts[m.idx[i + 1]], pts[m.idx[i + 2]]];
    if ((b[0] - a[0]) * (c[1] - a[1]) < (c[0] - a[0]) * (b[1] - a[1])) [b, c] = [c, b]; // aynı yöne dönsün: ön ve arka yüz birbirini silmesin
    g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath();
  }
  g.fill();
  return canvas;
}
