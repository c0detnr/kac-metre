// Oyunun açılışı: F-35'i bölgenin üstüne sür, atla, düş, paraşütü aç, in. Fizik rig.js'te, kumaş canopy.js'te; burası sahnenin akışı ve kamerası.
import * as THREE from 'three';
import { clamp, lerp } from './rules.js';
import { createJet } from './jet.js';
import { AIR, createRig } from './rig.js';
import { createCanopy } from './canopy.js';
import { createSky } from './sky.js';

export const DROP = {
  high: 215, speed: 40, turn: .62, limit: 28, // uçuş yüksekliği (m), hızı, dönüşü (radyan/sn), en geç atlama (sn)
  climb: 1.05, // kanopinin açılması ve kenara çıkış (sn)
  auto: 105, least: 60, // paraşüt bu yükseklikte kendiliğinden açılır; least: daha aşağıda elle açılmasına gerek kalmaz (m)
  deck: 160, // bulut katı (m)
  assist: 26, // bu yükseklikten sonra inilecek yer aranır (m)
  soft: 5, // bundan yavaş dokunuş koşarak, hızlısı yuvarlanarak biter (m/sn)
  roll: 1.05, run: .95, // iki bitişin süresi (sn)
};
const HIT = 1.55; // atlayıştan füzenin uçağı bulmasına (sn)
const HANG = 1.36; // omuz kayışının askerin ayağından yüksekliği (m)
const { smoothstep } = THREE.MathUtils;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const rnd = Math.random, spread = (a) => (rnd() - .5) * 2 * a;

/** (x, z)'ye en yakın inilebilir yer; reach içinde yoksa null. */
export function findLanding(x, z, fits, reach) {
  if (fits(x, z)) return { x, z };
  for (let r = 1.5; r <= reach; r += 1.5) {
    const n = Math.ceil(r * 3);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r;
      if (fits(u, v)) return { x: u, z: v };
    }
  }
  return null;
}

/** Şimdi atlansa inilebilecek daire: serbest düşüşteki kayma ve kubbenin süzülmesi. */
export function footprint(x, z, yaw) {
  const carry = DROP.speed * 1.4;
  return { x: x + Math.sin(yaw) * carry, z: z - Math.cos(yaw) * carry, r: 5 * AIR.carve + (DROP.auto - 40) / AIR.sink * AIR.glide[2] };
}

/** Bakılan yöne gidilirse inilecek nokta. */
export function forecast(r, high, { yaw, gas = 0, dive = false }) {
  const air = r.open ? high : Math.min(high, DROP.auto), g = AIR.glide, v = gas < 0 ? lerp(g[1], g[0], -gas) : lerp(g[1], g[2], gas), slow = r.open ? (1 - Math.min(1, r.fill)) * 30 : 32;
  const left = Math.max(0, air - slow) / (AIR.sink * (dive ? 1.7 : 1)), fall = r.open ? 0 : Math.max(0, high - DROP.auto) / 38, k = left * v + fall * AIR.carve * (gas * .8 + .3);
  return { x: r.x + Math.sin(yaw) * k + (r.vx - Math.sin(yaw) * v) * .5, z: r.z - Math.cos(yaw) * k + (r.vz + Math.cos(yaw) * v) * .5 };
}

/** Yere yakınken süzülme hedefi: gidilen yer uygunsa karışmaz, değilse en yakın uygun yere taşır. */
export function guide(r, high, input, fits, clear = () => true) {
  const left = Math.max(.25, high / AIR.sink), aim = forecast(r, high, input);
  if (!(r.spot && high < 7)) r.spot = fits(aim.x, aim.z) && clear(r, aim) ? { ...aim, own: true } : findLanding(aim.x, aim.z, fits, 40);
  if (!r.spot || (r.spot.own && high > 7)) return null;
  // Önce üstüne gelir, sonra dik iner: duvarın içinden geçmesin
  const t = Math.max(.35, left * .6), x = (r.spot.x - (r.x + r.cx) / 2) / t, z = (r.spot.z - (r.z + r.cz) / 2) / t, k = Math.min(1, 15 / (Math.hypot(x, z) || 1));
  return { x: x * k, z: z * k };
}

/** hooks: onJump, onDeploy, onOpen(g), onHit(pos), onCrash(pos), onFlak(pos), onTracer(a, b), onTouch(soft, hız), onStep() · step(pos, dx, dz): yerde duvara takılan yürüyüş · clear(a, b): arada bina yok */
export function createDrop({ scene, groundY, fits, clear, step, fx, hooks }) {
  const jet = createJet(), rig = createRig(), canopy = createCanopy(), sky = createSky(scene);
  jet.group.rotation.order = 'YXZ'; jet.group.visible = false; scene.add(jet.group, canopy.group);
  const j = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, vy: 0, state: 'gone' };
  const body = { q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), spin: new THREE.Vector3(), tumble: 0, twist: 0, twistV: 0, legs: [0, 0], legV: [0, 0], side: 0, sideV: 0, pos: new THREE.Vector3() };
  const cam = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dist: 18, rise: 4, fov: 60, roll: 0, eye: new THREE.Vector3(), yaw: 0, pitch: 0 };
  const foot = { x: 0, z: 0 }, was = new THREE.Vector3(), pull = new THREE.Vector3();
  let stage = 'done', time = 0, age = 0, puff = 0, flare = 0, floor = 0, high = 0, base = 0, flak = 0, tracer = 0, burst = 0, gun = null, armed = false, popped = false, wave = -1, soft = true, vx = 0, vz = 0, speed = 0, search = 0, goal = null, tuck = 0, clock = 0;

  function moveJet(dt, turn) {
    if (j.state === 'gone') return;
    if (j.state === 'hit') {
      j.vy -= 10 * dt; j.y += j.vy * dt; j.speed = Math.max(26, j.speed - 3 * dt);
      j.pitch += (-.95 - j.pitch) * (1 - Math.exp(-.6 * dt)); j.roll += 2.4 * dt; j.yaw += .1 * dt;
      if ((puff -= dt) <= 0) { puff = .04; fx.smoke(_a.set(j.x, j.y, j.z), 2.5); }
      if ((flare -= dt) <= 0) { flare = .2; fx.explosion(_a.set(j.x, j.y - .4, j.z), .75); }
    } else { j.yaw += turn * DROP.turn * dt; j.roll += (-turn * .85 - j.roll) * (1 - Math.exp(-3 * dt)); }
    j.x += Math.sin(j.yaw) * j.speed * dt; j.z -= Math.cos(j.yaw) * j.speed * dt;
    jet.group.position.set(j.x, j.y, j.z); jet.group.rotation.set(j.pitch, -j.yaw, j.roll);
    jet.flame.scale.setScalar(.85 + rnd() * .3);
    if (j.state === 'hit' && j.y < groundY(j.x, j.z) + 1.2) { j.state = 'gone'; jet.group.visible = false; hooks.onCrash(new THREE.Vector3(j.x, groundY(j.x, j.z) + .3, j.z)); }
  }
  /** Yerden kalkan füze, uçağın HIT sn sonraki yerine. */
  function launch() {
    const x = j.x + Math.sin(j.yaw) * j.speed * HIT, z = j.z - Math.cos(j.yaw) * j.speed * HIT;
    _b.set(x, j.y, z); _a.set(x + Math.sin(j.yaw + .7) * 40, j.y - 76, z - Math.cos(j.yaw + .7) * 40).sub(_b).setLength(HIT * 55).add(_b);
    fx.rocket(_a, _b);
  }
  function strike() {
    j.state = 'hit'; j.vy = 2; wave = Math.hypot(j.x - rig.x, j.y - rig.y, j.z - rig.z) / 340; hooks.onHit(_a.set(j.x, j.y, j.z));
  }

  /** Uçaksavar ve izli mermi: hava boş değildir. Yakın patlama paraşütü savurur. */
  function hostile(dt) {
    if ((flak -= dt) <= 0 && high > 30) {
      flak = 1.1 + rnd() * 1.9;
      const a = cam.yaw + spread(1.1), d = 14 + rnd() * 24; _a.set(rig.x + Math.sin(a) * d, rig.y + spread(9) - 3, rig.z - Math.cos(a) * d);
      hooks.onFlak(_a); const k = 34 / d;
      rig.gust((rig.x - _a.x) / d * k * 2.6, k * .9, (rig.z - _a.z) / d * k * 2.6); cam.vx += (rig.x - _a.x) / d * k; body.twistV += spread(k * 1.6);
    }
    if ((tracer -= dt) > 0) return;
    if (!burst) { burst = 4 + Math.floor(rnd() * 6); const a = cam.yaw + spread(1.3), d = 30 + rnd() * 45, x = rig.x + Math.sin(a) * d, z = rig.z - Math.cos(a) * d; gun = { x, z, y: groundY(x, z) + 1.4, miss: 1.5 + rnd() * 6, a: rnd() * 6.3 }; }
    tracer = --burst ? .09 : .6 + rnd() * 1.5;
    _a.set(gun.x, gun.y, gun.z); _b.set(rig.x + rig.vx * .4 + Math.cos(gun.a) * gun.miss + spread(1), rig.y + rig.vy * .4 + spread(1.5), rig.z + rig.vz * .4 + Math.sin(gun.a) * gun.miss + spread(1));
    _b.sub(_a).multiplyScalar(1.5).add(_a);
    hooks.onTracer(_a, _b, gun.miss < 3.5);
  }

  /** Bedenin duruşu: up vektörü hedefini yayla kovalar, takla ve ip burulması üstüne biner. */
  function posture(dt, { yaw, side, dive, gas }, soldier) {
    const falling = stage === 'fall', f = _v.set(Math.sin(yaw), 0, -Math.cos(yaw));
    if (falling) {
      const lean = dive ? 2.35 : lerp(1.15, 1.5, (gas + 1) / 2); // karın üstü; dalışta baş aşağı
      _a.copy(f).multiplyScalar(Math.sin(lean)).addScaledVector(UP, Math.cos(lean)); _a.x += Math.cos(yaw) * side * .45; _a.z += Math.sin(yaw) * side * .45; _a.normalize();
    } else _a.set(rig.cx - rig.x, rig.cy - rig.y, rig.cz - rig.z).normalize().lerp(UP, .12).normalize();
    const w = falling ? 5.5 : 9; body.spin.addScaledVector(_b.subVectors(_a, body.up), w * w * dt).multiplyScalar(Math.exp(-2 * .55 * w * dt));
    body.up.addScaledVector(body.spin, dt).normalize();
    body.tumble *= Math.exp(-2.1 * dt); if (Math.abs(body.tumble) < .01) body.tumble = 0;
    body.twistV += (-7 * body.twist - 1.5 * body.twistV) * dt; body.twist += body.twistV * dt;
    body.q.setFromUnitVectors(UP, body.up);
    if (body.tumble) body.q.premultiply(_q.setFromAxisAngle(_b.set(Math.cos(yaw), .25, Math.sin(yaw)).normalize(), -body.tumble));
    // Bacaklar bedenin ivmesinin gerisinde kalır
    const forward = clamp((pull.x * f.x + pull.z * f.z) * .035, -.6, .6), across = clamp((pull.x * Math.cos(yaw) + pull.z * Math.sin(yaw)) * .03, -.45, .45), lift = clamp((pull.y + 0) * .006, -.25, .3);
    for (const s of [0, 1]) {
      const flap = falling ? Math.sin(clock * (13 + s * 2.3)) * .07 : Math.sin(clock * 1.9 + s * 1.4) * .035;
      body.legV[s] += ((-forward + lift + flap - body.legs[s]) * 46 - 5.2 * body.legV[s] * (1 + s * .25)) * dt; body.legs[s] += body.legV[s] * dt;
    }
    body.sideV += ((-across - body.side) * 40 - 5 * body.sideV) * dt; body.side += body.sideV * dt;
    tuck += ((stage === 'chute' && high < 11 ? 1 : 0) - tuck) * (1 - Math.exp(-5 * dt));
    const air = soldier.air, ease = 1 - Math.exp(-6 * dt), held = stage === 'chute' && rig.time > .35;
    air.risers += ((held ? 1 : 0) - air.risers) * ease; air.spread += ((falling && !dive || stage === 'chute' && !held ? 1 : 0) - air.spread) * ease; air.tuck = tuck;
    air.legs[0] = body.legs[0]; air.legs[1] = body.legs[1]; air.side = body.side;
    air.pull[0] = clamp(rig.brake + Math.max(0, -rig.turn) * .75, 0, 1); air.pull[1] = clamp(rig.brake + Math.max(0, rig.turn) * .75, 0, 1);
    soldier.setFacing(Math.PI / 2 - yaw - body.twist, true);
    const grip = lerp(.95, HANG, stage === 'chute' ? clamp(rig.time / .6, 0, 1) : 0);
    soldier.group.quaternion.copy(body.q);
    soldier.group.position.set(rig.x, rig.y, rig.z).sub(_a.set(0, grip, 0).applyQuaternion(body.q));
  }

  function touch(yaw, soldier) {
    vx = rig.vx; vz = rig.vz; speed = -rig.vy; soft = speed < DROP.soft; stage = 'land'; time = 0; popped = false;
    foot.x = rig.x; foot.z = rig.z;
    // Bakışa çapraz bir hız hep vardır: durduğu yere çakılmasın
    const v = Math.hypot(vx, vz), a = v > 1.2 ? Math.atan2(vx, -vz) : yaw, go = clamp(v, soft ? 3 : 3.4, 6); vx = Math.sin(a) * go; vz = -Math.cos(a) * go;
    body.heading = a; canopy.release(rig, groundY, a + (rnd() < .5 ? .75 : -.75));
    cam.vy -= soft ? 2.2 : 5; soldier.setState(soft ? 'run' : 'crouch'); hooks.onTouch(soft, speed);
  }
  /** Yere değdikten sonra: koşarak yavaşlar ya da omzunun üstünde yuvarlanıp kalkar. */
  function landing(dt, yaw, soldier) {
    const long = soft ? DROP.run : DROP.roll, t = Math.min(1, time / long), k = soft ? 1 - .75 * t : t < .75 ? 1 : (1 - t) * 4;
    const fx0 = foot.x, fz0 = foot.z, sound = fits(fx0, fz0);
    step(foot, vx * k * dt * .8, vz * k * dt * .8);
    if (sound && !fits(foot.x, foot.z)) { foot.x = fx0; foot.z = fz0; } // suya ya da köşeye koşma
    const y = groundY(foot.x, foot.z), a = soft ? 0 : Math.PI * 2 * smoothstep(t, .04, .86), hub = .52;
    soldier.setFacing(Math.PI / 2 - body.heading, true);
    // Omuz üstü: eksen dümdüz sağ değil, biraz çapraz
    _q.setFromAxisAngle(_a.set(Math.cos(body.heading), .22 * Math.sin(a / 2), Math.sin(body.heading)).normalize(), -a);
    if (soft) { const lean = .3 * (1 - t) * Math.sin(Math.min(1, t * 5) * Math.PI / 2); _q.setFromAxisAngle(_a.set(Math.cos(body.heading), 0, Math.sin(body.heading)), -lean); }
    soldier.group.quaternion.copy(_q);
    soldier.group.position.set(foot.x, y + (soft ? 0 : hub), foot.z); if (!soft) soldier.group.position.sub(_a.set(0, hub, 0).applyQuaternion(_q));
    if (!soft && !popped && t > .35) { popped = true; hooks.onStep(); }
    if (!soft && t > .86 && soldier.state === 'crouch') soldier.setState('walk');
    rig.x = foot.x; rig.z = foot.z; rig.y = y + 1.1; rig.vx = vx * k; rig.vz = vz * k; rig.vy = 0;
    if (t < 1) return false;
    if (!fits(foot.x, foot.z)) Object.assign(foot, findLanding(foot.x, foot.z, fits, 40) ?? {});
    rig.x = foot.x; rig.z = foot.z;
    soldier.group.quaternion.identity(); stage = 'done'; sky.hide(); return true;
  }

  return {
    ready: jet.ready, jet: j, rig, foot, canopy,
    get stage() { return stage; }, get high() { return high; }, get speed() { return speed; }, get soft() { return soft; },
    get out() { return stage !== 'jet' && !(stage === 'climb' && time < DROP.climb * .45); },
    /** Ayaklar yerde mi: asker zemini kendi bulur. */
    get grounded() { return stage === 'land' || stage === 'done'; },
    /** Shader derlensin diye açılışta bir kez görünür. */
    show(on, at) { jet.group.visible = on; if (on) { jet.group.position.copy(at); rig.start({ x: at.x, y: at.y, z: at.z, cx: at.x, cy: at.y + 7, cz: at.z, yaw: 0, fill: 1, time: 9 }); canopy.fly(rig, 0); sky.update(at, { x: 0, y: -40, z: 0 }, at.y); sky.show(); } else { canopy.hide(); sky.hide(); } },
    start(x, z, yaw) {
      base = groundY(x, z);
      Object.assign(j, { x, y: base + DROP.high, z, yaw, pitch: 0, roll: 0, speed: DROP.speed, vy: 0, state: 'fly' });
      stage = 'jet'; time = age = 0; goal = null; armed = false; wave = -1; flak = 1.2; tracer = .8; burst = 0; tuck = 0; popped = false;
      Object.assign(cam, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dist: 18, rise: 4, fov: 60, roll: 0 });
      body.up.set(0, 1, 0); body.spin.set(0, 0, 0); body.tumble = body.twist = body.twistV = body.side = body.sideV = 0; body.legs.fill(0); body.legV.fill(0);
      jet.lid(0); jet.group.visible = true; canopy.hide();
    },
    /** Space: uçakta atlar, düşerken paraşütü açar. */
    act() {
      if (stage === 'jet' && age > .6) { stage = 'climb'; time = 0; hooks.onLid(); }
      else if (stage === 'fall' && time > .9) this.deploy();
    },
    deploy() { stage = 'chute'; time = 0; popped = false; rig.yaw = cam.yaw; rig.deploy(); body.twistV += spread(5); hooks.onDeploy(); },
    stop() { stage = 'done'; j.state = 'gone'; jet.group.visible = false; canopy.hide(); sky.hide(); },
    /** input: { turn, gas, dive, brake, yaw, pitch }. true: iniş bitti, oyuncu ayakta. */
    update(dt, input, soldier) {
      const { turn, gas, dive, brake, yaw } = input;
      time += dt; age += dt; clock += dt; cam.yaw = yaw; cam.pitch = input.pitch;
      if (stage === 'jet' && age > DROP.limit) this.act();
      moveJet(dt, stage === 'jet' ? turn : 0);
      if (stage === 'jet' || stage === 'climb') {
        const k = stage === 'climb' ? clamp(time / DROP.climb, 0, 1) : 0, up = smoothstep(k, .45, 1);
        jet.lid(smoothstep(k, 0, .6));
        // Kokpitten doğrulur, sol kenara çıkar
        _a.set(-.55 * up, -.35 + 1.15 * up, -5.1).applyEuler(jet.group.rotation).add(jet.group.position);
        Object.assign(rig, { x: _a.x, y: _a.y + .95, z: _a.z, vx: Math.sin(j.yaw) * j.speed, vy: 0, vz: -Math.cos(j.yaw) * j.speed, open: false }); high = rig.y - base;
        soldier.group.position.copy(_a); soldier.group.quaternion.identity(); soldier.setFacing(Math.PI / 2 - j.yaw, true); was.set(rig.vx, rig.vy, rig.vz);
        if (k < 1) return false;
        stage = 'fall'; time = 0; soldier.setState('hang');
        // Kenardan sola ve yukarı iter; hava akımı geriye savurup çevirir
        rig.start({ yaw, vx: rig.vx * .82 - Math.cos(j.yaw) * 6.5, vy: 5.2, vz: rig.vz * .82 - Math.sin(j.yaw) * 6.5 });
        body.up.set(0, 1, 0); body.tumble = -Math.PI * 2.15; launch(); hooks.onJump();
        return false;
      }
      if (stage === 'land') return landing(dt, yaw, soldier);

      floor = groundY(rig.x, rig.z); high = rig.y - HANG - floor;
      if (j.state === 'fly' && (popped ? 9 : stage === 'fall' ? time : HIT) >= HIT) strike();
      if (wave >= 0 && (wave -= dt) < 0) { const dx = rig.x - j.x, dz = rig.z - j.z, l = Math.hypot(dx, dz) || 1; rig.gust(dx / l * 5, 1.5, dz / l * 5); cam.vx += dx / l * 4; cam.vz += dz / l * 4; }
      if (stage === 'fall' && high < DROP.auto) this.deploy();
      if (!brake) armed = stage === 'chute' && rig.fill > .8;
      hostile(dt);
      if (stage === 'chute' && high < DROP.assist) { if ((search -= dt) <= 0) { search = .2; goal = guide(rig, high, input, fits, clear); } } else { goal = null; rig.spot = null; }
      rig.update(dt, { yaw, side: turn, gas, dive, brake: brake && armed, goal: high < DROP.assist ? goal : null });
      if (stage === 'chute' && !popped && rig.fill > .55) { popped = true; hooks.onOpen(rig.load); cam.vy -= 5; }
      pull.set(rig.vx, rig.vy, rig.vz).sub(was).divideScalar(dt); was.set(rig.vx, rig.vy, rig.vz);
      // Kamera bedenin ivmesinin gerisinde kalır
      cam.vx -= clamp(pull.x, -60, 60) * .22 * dt; cam.vy -= clamp(pull.y, -60, 60) * .3 * dt; cam.vz -= clamp(pull.z, -60, 60) * .22 * dt;
      posture(dt, { yaw: stage === 'chute' ? rig.yaw : yaw, side: turn, dive, gas }, soldier);
      if (rig.open) canopy.fly(rig, clock);
      floor = groundY(rig.x, rig.z);
      if (rig.y - HANG <= floor) touch(yaw, soldier);
      return false;
    },
    /** İnen oyuncunun ardında uçağın düşüşü ve kumaş sürer. */
    drift(dt) { clock += dt; if (j.state === 'fly') strike(); moveJet(dt, 0); canopy.settle(dt); },
    settle: canopy.settle,
    /** { eye, yaw, pitch, roll, fov }. Beden yay üstünde izlenir, hız arttıkça görüş açılır ve titrer. */
    camera(dt) {
      const { yaw, pitch } = cam, v = Math.hypot(rig.vx, rig.vy, rig.vz), rush = stage === 'jet' || stage === 'climb' ? .15 : smoothstep(v, 9, 46), near = stage === 'land' ? 1 : stage === 'chute' ? 1 - clamp(high / 9, 0, 1) : 0;
      const w = 7.5; for (const k of ['x', 'y', 'z']) { const u = 'v' + k; cam[u] += (-w * w * cam[k] - 2 * .42 * w * cam[u]) * dt; cam[k] += cam[u] * dt; }
      const wide = stage === 'jet' ? 18 : stage === 'climb' ? 6.2 : stage === 'fall' ? 5.4 : lerp(12.5, 3.6, near), tall = stage === 'jet' ? 2.4 : stage === 'climb' ? 1.3 : stage === 'fall' ? .9 : lerp(2.6, .85, near), k = 1 - Math.exp(-(stage === 'chute' ? 2.6 : 3.4) * dt);
      cam.dist += (wide - cam.dist) * k; cam.rise += (tall - cam.rise) * k;
      cam.fov += (lerp(lerp(60, 47, near), 82, rush) - cam.fov) * (1 - Math.exp(-4 * dt));
      const lean = stage === 'jet' ? -j.roll * .22 : stage === 'chute' ? rig.turn * .11 + clamp((rig.x - rig.cx) * Math.cos(yaw) + (rig.z - rig.cz) * Math.sin(yaw), -4, 4) * -.035 : 0;
      cam.roll += (lean - cam.roll) * (1 - Math.exp(-3.5 * dt));
      const u = stage === 'jet' ? 0 : stage === 'climb' ? smoothstep(time, 0, DROP.climb * .8) : 1, flat = Math.cos(pitch) * cam.dist;
      const x = lerp(j.x, rig.x, u) + cam.x, y = lerp(j.y, rig.y, u) + cam.y, z = lerp(j.z, rig.z, u) + cam.z;
      cam.eye.set(x - Math.sin(yaw) * flat, y + cam.rise - Math.sin(pitch) * cam.dist, z + Math.cos(yaw) * flat);
      cam.eye.y = Math.max(cam.eye.y, groundY(cam.eye.x, cam.eye.z) + .5);
      const buzz = rush * rush * .009, n = (a, b) => Math.sin(clock * a) * .6 + Math.sin(clock * b + 1.7) * .4;
      if (stage !== 'done') sky.update(cam.eye, stage === 'jet' || stage === 'climb' ? { x: rig.vx * .6, y: 0, z: rig.vz * .6 } : { x: rig.vx, y: rig.vy, z: rig.vz }, base + DROP.deck);
      return { eye: cam.eye, yaw: yaw + buzz * n(47, 71), pitch: pitch + buzz * n(53, 83), roll: cam.roll + buzz * n(41, 67), fov: cam.fov, rush, near };
    },
  };
}
