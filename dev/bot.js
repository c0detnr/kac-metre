// Denge botu: oyunu çizmeden, hızlandırılmış oynar. Tarayıcı konsolunda ya da testte:
//   const { playRounds } = await import('/dev/bot.js'); playRounds(__game, 10)
// Girdiyi fare ve tuşların kullandığı aynı controls'a verir; tepki gecikmesi ve nişan hatasıyla ortalama bir oyuncuya benzer.
import { Vector3 } from 'three';
import { OPTICS, WEAPONS } from '../src/rules.js';

const eye = new Vector3(), dir = new Vector3();
const LOOK = 0.0021; // input.js, fare

export function createBot(game, { react = 0.32, error = 0.013, speed = 2.6 } = {}) {
  const { controls: c, me } = game;
  let t = 0, up = 0, rest = 0, target = null, since = 0, ran = -9, think = 0, ex = 0, ey = 0, stand = false, fire = false, wrap = false, noticed = 0, open = 0;
  const hold = (button, on) => { if (button === 2 ? stand !== on : fire !== on) { c.mouse(button, on, on ? 0 : 1); if (button === 2) stand = on; else fire = on; } };
  const press = (code) => { c.key(code, true); c.key(code, false); };
  const integrity = (i) => (game.map.spots[i] ? game.covers.integrity(game.map.spots[i].cover) : -1);

  return function step(dt) {
    t += dt; think -= dt;
    const p = game.player, gun = game.gear.gun;
    if (game.phase !== 'play') { hold(0, false); hold(2, false); return; }
    // Kaçılacak bir şey: fark etmesi zaman alır
    const danger = game.threats.shells.some((s) => s.heard && Math.abs(s.x - me.x) < 4) || game.threats.drone?.lock > 0
      || game.threats.grenades.some((g) => g.on && g.landed && !g.ours && Math.abs(g.mesh.position.x - me.x) < 3);
    noticed = danger ? noticed + dt : 0;
    open = p.hole !== null ? open + dt : 0; // önündeki deliği görür, birazdan kaçar
    const bad = open > 1.5 || integrity(p.index) < 0.45;
    if ((noticed > react * 1.6 || bad) && me.state !== 'run' && t - ran > 1.6) {
      hold(0, false); hold(2, false);
      press(integrity(p.index + 1) >= integrity(p.index - 1) ? 'KeyD' : 'KeyA');
      ran = t; return;
    }
    const need = p.bleed > 0 && me.state !== 'run' && !danger && !bad;
    if (need !== wrap) { wrap = need; c.key('KeyF', wrap); }
    if (wrap) { hold(0, false); hold(2, false); return; }
    if (think <= 0) {
      think = 0.25;
      if (p.jam && p.busy <= 0) press('KeyR');
      if (gun.mag < 10 && game.gear.canLoad && !target && p.busy <= 0) press('KeyR');
      const k = game.pickupNear();
      if (k && !k.left && (k.weapon === 'ammo' || !game.gear.back || (OPTICS[k.weapon]?.name && !gun.optic && WEAPONS[gun.weapon].fits.includes(k.weapon)))) press('KeyE');
    }
    if (me.state === 'run') return;

    game.render.aimRay(eye, dir);
    const yaw = Math.atan2(dir.x, -dir.z), pitch = Math.asin(dir.y);
    let best = null, score = Infinity, by = 0, bp = 0;
    const consider = (o, x, y, z, bias) => {
      const a = Math.atan2(x - eye.x, eye.z - z) - yaw, b = Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z)) - pitch;
      const s = Math.hypot(a, b) + bias - (o === target ? 0.15 : 0);
      if (s < score) { score = s; best = o; by = a; bp = b; }
    };
    const d = game.threats.drone;
    if (d && d.z > -26 && (d.phase === 'look' || d.phase === 'hunt')) consider(d, d.x, d.y, d.z, -1);
    for (const e of game.infantry.list) {
      if (e.phase === 'crawl' || (e.phase === 'hide' && e !== target)) continue;
      consider(e, e.x, game.map.groundY(e.x, e.z) + ({ prone: 0.35, crouch: 0.95 }[e.s.state] ?? 1.25), e.z, -e.z * 0.004);
    }
    if (best !== target) { target = best; since = t; ex = (Math.random() - 0.5) * 0.05; ey = (Math.random() - 0.5) * 0.03; }
    const able = target && p.busy <= 0 && !p.jam && gun.mag > 0;
    if (stand && (me.suppress > 0.8 || t - up > 2.8)) { rest = t + 0.8 + Math.random() * 1.2; }
    if (!able || t < rest) { hold(0, false); hold(2, false); return; }
    if (!stand) { up = t; hold(2, true); }
    if (t - since < react) return;
    ex += (Math.random() - 0.5) * error * 0.6 - ex * dt * 5; ey += (Math.random() - 0.5) * error * 0.6 - ey * dt * 5;
    const m = speed * dt, k = Math.min(1, dt * 9), clamp = (v) => Math.max(-m, Math.min(m, v));
    c.turn(clamp((by + ex) * k) * p.zoom / LOOK, -clamp((bp + ey) * k) * p.zoom / LOOK);
    hold(0, t - up > 0.25 && !(p.blocked && gun.weapon === 'launcher') && Math.hypot(by, bp) < 0.035);
  };
}

/** n eli oynar; her biri { time, wave, cause, map, ... }. Oyun `held` iken çizilmez. */
export async function playRounds(game, n, options) {
  const rounds = [];
  game.held = true;
  for (let i = 0; i < n; i++) {
    if (game.phase !== 'play' || i) { game.reset(); game.begin(); }
    const step = createBot(game, options), hits = [];
    let last = 0, k = 0, time = 0, shots = 0, mag = 30;
    while (game.phase === 'play' && time < 900) {
      step(1 / 45); game.update(1 / 45); time += 1 / 45;
      if (game.gear.gun.mag === mag - 1) shots++; mag = game.gear.gun.mag;
      if (game.player.hits > last) { last = game.player.hits; hits.push(`${time.toFixed(0)} ${game.player.cause}`); }
      if (++k % 900 === 0) await new Promise((r) => setTimeout(r)); // sekme donmasın
    }
    rounds.push({ time: Math.round(time), wave: game.director.wave, cause: game.player.epitaph?.[2][0] ?? 'sürüyor', where: `${game.map.id} ${game.mood.time} ${game.mood.weather}`, shots, guns: game.gear.slots.map((s) => s && `${s.weapon} ${s.mag + s.reserve}`).join('+'), allies: game.allies.list.length, hits });
  }
  game.held = false;
  return rounds;
}
