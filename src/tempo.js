// Serbest haritanın temposu: ağır çatışma, kısa sessizlik, sürekli gök tehdidi. Saf; testi tempo.test.js.
import { lerp, range } from './rules.js';

const HUSH = [2.5, 4]; // çatışmadan sonraki sessizlik (sn)
const LULL = 1; // silahlar bu kadar susunca çatışma bitmiş sayılır
const IDLE = 6; // çağrılan bu sürede temas kurmadıysa yenisi: 10 sn dolmadan yolda biri olur
const FIGHT = [35, 60]; // takviyenin sürdüğü süre (sn)
const MORE = [6, 9]; // iki takviye arası (sn)
const HARD = 300; // en sert hâline geliş (sn)
const FOES = [8, 13], SWARM = [1, 3]; // aynı anda düşman ve havadaki dron, başta ve en sertte
const MOST = 14; // haritadaki düşman tavanı
const DRONE = [[16, 24], [9, 14]], SHELL = [[32, 50], [18, 30]]; // iki dron ve iki top arası (sn), başta ve en sertte
const APART = 3; // top ile dron üst üste binmez (sn)

/** update(dt, now): now = { contact, enemies, allies, drones, down, inside, open }. inside: çatı altında, dron gelmez. open: 0 sık bina, 1 açık arazi; açıkta gök, şehirde piyade ağır basar. */
export function createTempo({ rnd = Math.random } = {}) {
  let quiet = true, met = false, left = 2, age = 0, idle = 0, fight = 0, more = 0, ally = 0;
  let drone = 10, shell = range(SHELL[0], rnd), sky = 0; // sky: gökten son geleni bu kadar önce yolladı

  const at = ([a, b]) => lerp(a, b, Math.min(1, age / HARD));
  const next = ([a, b]) => lerp(range(a, rnd), range(b, rnd), Math.min(1, age / HARD));
  function begin() { quiet = false; fight = range(FIGHT, rnd); more = range(MORE, rnd); }
  function send(room) {
    const count = Math.max(1, Math.min(4, room));
    more = range(MORE, rnd); idle = 0;
    return { type: count > 2 ? 'assault' : 'patrol', count };
  }
  /** Dron ve top piyadeden bağımsız işler; yerde yatan oyuncuya gelmez. */
  function heaven(dt, { drones = 0, down = false, inside = false, open = 0.4 }) {
    drone -= dt * lerp(0.8, 1.25, open); if (inside) drone = Math.max(drone, 4); // kapıdan çıkar çıkmaz dalmasın
    shell -= dt; sky += dt;
    if (down || sky < APART) return null;
    if (drone <= 0 && drones < Math.round(at(SWARM))) {
      drone = next(DRONE); sky = 0;
      const k = rnd();
      return { type: 'drone', kind: k < 0.55 ? 'dive' : k < 0.8 ? 'bomb' : 'scout' };
    }
    if (shell <= 0) { shell = next(SHELL); sky = 0; return { type: 'shell' }; }
    return null;
  }

  function update(dt, now) {
    age += dt; idle += dt; left -= dt; fight -= dt; more -= dt; ally -= dt;
    const above = heaven(dt, now), room = Math.floor(at(FOES) + lerp(1, -1, now.open ?? 0.4)) - now.enemies;
    if (now.contact) { idle = 0; met = true; if (quiet) begin(); }
    if (above) return above;
    if (ally <= 0 && now.allies < 4) { ally = range([10, 18], rnd); return { type: 'ally' }; }
    if (quiet) { if (left > 0) return null; begin(); met = false; return send(room); }
    if (now.contact) return fight > 0 && more <= 0 && room > 0 ? send(room) : null;
    if (met && idle >= LULL && idle < 3.5 && (now.enemies < 2 || fight <= 0)) { quiet = true; left = range(HUSH, rnd); return null; }
    if (idle < IDLE) return null;
    if (now.enemies < MOST) return send(room);
    drone = Math.min(drone, 0); // uzakta kalanlar tavanı doldurduysa sessizliği piyade değil dron bozar
    return null;
  }
  return { update };
}

/** Doğuş yeri: 28-60 m uzakta, clear(post) false (görünmüyor); dörtte bir arkadan. Uygun yer yoksa null. */
export function spawnPoint(posts, me, clear, rnd = Math.random) {
  const ahead = [], back = [], fx = Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  for (const p of posts) {
    const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz);
    if (d >= 28 && d <= 60) ((dx * fx + dz * fz) / d < -0.35 ? back : ahead).push(p);
  }
  for (const group of rnd() < 0.25 ? [back, ahead] : [ahead, back]) {
    while (group.length) {
      const p = group.splice(Math.floor(rnd() * group.length), 1)[0];
      if (!clear(p)) return p;
    }
  }
  return null;
}
