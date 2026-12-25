// Yaklaşan top mermisi: ıslık yok, yırtılan hava ve büyüyen uğultu. sounds/whistle_1.mp3 ve _2 buradan çıkar (ffmpeg gerekir).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SR = 44100, LENGTH = 3;
const DIR = fileURLToPath(new URL('../sounds/', import.meta.url));

function incoming(seed) {
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  const out = new Float32Array(SR * LENGTH);
  /** Durum değişkenli süzgeç: bant ve alçak geçiren çıkış birlikte. */
  const filter = () => { let low = 0, band = 0; return (x, hz, damp) => { const f = 2 * Math.sin(Math.PI * hz / SR); low += f * band; band += f * (x - low - damp * band); return { low, band }; }; };
  const deep = filter(), body = filter(), tear = filter();
  let flutter = 0, goal = 0, hold = 0, peak = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length, white = rnd();
    if (--hold <= 0) { hold = SR / (22 + 22 * Math.abs(rnd())); goal = rnd(); } // düzensiz çırpınma: yırtılma hissi
    flutter += (goal - flutter) * 0.004;
    const near = t ** 2.2;
    const rumble = deep(white, 110 + 70 * t, 0.9).low * 5 * near;
    const roar = body(white, 420 - 120 * t, 0.8).band * 1.5 * near;
    const rip = tear(white, 1500 - 700 * t, 0.7).band * (0.35 + 0.65 * Math.abs(flutter)) * (0.12 + 0.9 * near);
    out[i] = Math.tanh((rumble + roar + rip) * 1.3) * Math.min(1, t * 12);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  return out.map((v) => v / peak * 0.8);
}
for (const [n, seed] of [[1, 7331], [2, 90210]]) {
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-b:a', '128k', `${DIR}whistle_${n}.mp3`], { input: Buffer.from(incoming(seed).buffer) });
  if (status) throw new Error(String(stderr));
}
