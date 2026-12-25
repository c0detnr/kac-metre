// Serbest haritanın temposu: çatışma, tedirgin sessizlik, yeniden. Saf; testi tempo.test.js.
import { lerp, range } from './rules.js';

const HUSH = [4, 6]; // çatışmadan sonraki sessizlik (sn); yaralıya 2 sn daha
const LULL = 1; // silahlar bu kadar susunca çatışma bitmiş sayılır
const IDLE = 6; // çağrılan bu sürede temas kurmadıysa yenisi: 10 sn dolmadan yolda biri olur
const FIGHT = [28, 50]; // takviyenin sürdüğü süre (sn)
const MORE = [9, 14]; // iki takviye arası (sn)
const SKY = [45, 80]; // iki dron ya da top arası (sn)
const HARD = 450; // aynı anda 4 düşmandan 9'a çıkış (sn)

export function createTempo({ rnd = Math.random } = {}) {
  let quiet = true, met = false, sky = range(SKY, rnd), wasSky = false;
  let left = 3, age = 0, idle = 0, fight = 0, more = 0, ally = 0;

  function begin(now) { quiet = false; fight = range(FIGHT, rnd); more = range(MORE, rnd) * (now.wounded ? 1.6 : 1); }

  /** Yaralıya bir kişi eksik gelir. */
  function send(now, room) {
    const count = Math.max(1, Math.min(4, room) - (now.wounded ? 1 : 0));
    more = range(MORE, rnd) * (now.wounded ? 1.6 : 1); idle = 0; wasSky = false;
    return { type: count > 2 ? 'assault' : 'patrol', count };
  }

  function wake(now, room) {
    begin(now); met = false;
    if (wasSky || sky > 0 || now.wounded || (room > 0 && rnd() < 0.5)) return send(now, room);
    sky = range(SKY, rnd); wasSky = true; idle = 0;
    return { type: rnd() < 0.6 ? 'drone' : 'shell' };
  }

  function update(dt, now) {
    age += dt; idle += dt; left -= dt; fight -= dt; more -= dt; sky -= dt; ally -= dt;
    const room = Math.floor(lerp(4, 9, Math.min(1, age / HARD))) - now.enemies;
    if (now.contact) { idle = 0; met = true; if (quiet) begin(now); }
    if (ally <= 0 && now.allies < (age < 180 ? 3 : 4)) { ally = range([14, 24], rnd); return { type: 'ally' }; }
    if (quiet) return left <= 0 ? wake(now, room) : null;
    if (now.contact) return fight > 0 && more <= 0 && room > 1 ? send(now, room) : null;
    if (met && idle >= LULL && idle < 3.5 && (now.enemies < 2 || fight <= 0)) {
      quiet = true; left = Math.min(range(HUSH, rnd) + (now.wounded ? 2 : 0), 9.5 - idle); // susalı 10 sn olmasın
      return { type: 'calm' };
    }
    return idle >= IDLE ? wake(now, room) : null;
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
