// Oyunun açılışı: F-35'i bölgenin üstüne sür, Space ile atla, paraşütle in. Uçak sen atladıktan sonra vurulur.
import * as THREE from 'three';
import { clamp, lerp } from './rules.js';
import { createJet } from './jet.js';

export const DROP = {
  high: 88, speed: 34, turn: .62, limit: 28, // uçuş yüksekliği (m), hızı, dönüşü (radyan/sn), en geç atlama (sn)
  open: .9, fall: 1, // kanopinin açılması, paraşütsüz düşüş (sn)
  sink: 7.5, dive: 14, glide: [5, 10, 14], // iniş hızı, Shift'le; S, serbest, W ile yatay hız (m/sn)
  lock: 24, // bu yükseklikten sonra boş bir yere süzülür (m)
};
const HIT = 1.7; // atlayıştan füzenin uçağı bulmasına (sn)
const { smoothstep } = THREE.MathUtils;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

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

/** Şimdi atlansa inilebilecek daire: uçağın hızı biraz ileri taşır. */
export function footprint(x, z, yaw, high = DROP.high) {
  const time = high / DROP.sink, carry = DROP.speed * .9;
  return { x: x + Math.sin(yaw) * carry, z: z - Math.cos(yaw) * carry, r: time * DROP.glide[2] * .8 };
}

/** Süzülme. s: { x, y, z, vx, vy, vz, spot }. floor: altındaki zemin. true: yere değdi. */
export function glide(s, dt, { yaw, gas = 0, dive = false, floor, fits }) {
  const h = s.y - floor, sink = (dive ? DROP.dive : DROP.sink) * lerp(.55, 1, clamp(h / 7, 0, 1)), left = Math.max(.15, h / sink);
  const [slow, free, fast] = DROP.glide, v = gas < 0 ? lerp(free, slow, -gas) : lerp(free, fast, gas);
  let gx = Math.sin(yaw) * v, gz = -Math.cos(yaw) * v, k = 1 - Math.exp(-1.6 * dt);
  if (h < DROP.lock) {
    s.spot ??= findLanding(s.x + s.vx * left * .7, s.z + s.vz * left * .7, fits, 45);
    if (s.spot) { gx = (s.spot.x - s.x) / left; gz = (s.spot.z - s.z) / left; k = 1 - Math.exp(-7 * dt); }
  }
  s.vx += (gx - s.vx) * k; s.vz += (gz - s.vz) * k;
  s.vy += (-sink - s.vy) * (1 - Math.exp(-3.2 * dt));
  s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
  return s.y <= floor + .02;
}

/** Dilimli yuvarlak kubbe ve ipleri. Asılma noktası (0,0,0). */
function buildChute() {
  const N = 24, ROWS = 9, SUB = 4, R = 3.3, HIGH = 6.2, pos = [], color = [], index = [], lines = [];
  const cloth = [new THREE.Color(0x59603f), new THREE.Color(0x4a5136)];
  const at = (u, row) => { // u: dilim cinsinden açı
    const t = row / ROWS, a = u / N * Math.PI * 2, belly = Math.abs(Math.sin(u % 1 * Math.PI));
    const p = lerp(.1, 1.72, t), r = R * Math.sin(p) * (1 + .055 * belly * t);
    return [Math.cos(a) * r, HIGH + R * .72 * Math.cos(p) + .1 * belly * t + (row === ROWS ? .16 * belly : 0), Math.sin(a) * r];
  };
  for (let n = 0; n < N; n++) {
    const base = pos.length / 3, c = cloth[n % 2];
    for (let row = 0; row <= ROWS; row++) for (let s = 0; s <= SUB; s++) { // u % 1 komşu dilime sıçramasın
      pos.push(...at(n + Math.min(s / SUB, .9999), row)); const k = lerp(1.15, .8, row / ROWS); color.push(c.r * k, c.g * k, c.b * k);
    }
    for (let row = 0; row < ROWS; row++) for (let s = 0; s < SUB; s++) {
      const i = base + row * (SUB + 1) + s, j = i + SUB + 1;
      index.push(i, i + 1, j, i + 1, j + 1, j);
    }
    const [x, y, z] = at(n, ROWS), side = x < 0 ? -1 : 1;
    lines.push(x, y, z, side * .17, 1.05, z * .03, side * .17, 1.05, z * .03, side * .16, 0, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index); geo.computeVertexNormals();
  const cords = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide })),
    new THREE.LineSegments(cords, new THREE.LineBasicMaterial({ color: 0x3a3a30 })));
  return group;
}

/** Sahne parçaları bir kez kurulur; start() her oyunda yeniden başlatır. onCrash(pos), onHit(pos), onOpen(), onJump() oyuna haber verir. */
export function createDrop({ scene, groundY, fits, fx, onJump, onHit, onOpen, onCrash }) {
  const jet = createJet(), chute = buildChute(), eye = new THREE.Vector3(), focus = new THREE.Vector3(), slip = new THREE.Vector3();
  jet.group.rotation.order = 'YXZ';
  jet.group.visible = chute.visible = false; scene.add(jet.group, chute);
  const j = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, vy: 0, state: 'gone', smoke: 0 };
  const s = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spot: null };
  let stage = 'done', time = 0, age = 0, puff = 0, dist = 18, rise = 4;

  function moveJet(dt, turn) {
    if (j.state === 'gone') return;
    if (j.state === 'hit') {
      j.vy -= 9 * dt; j.y += j.vy * dt; j.speed = Math.max(24, j.speed - 3 * dt);
      j.pitch += (-.75 - j.pitch) * (1 - Math.exp(-.8 * dt)); j.roll += 2.1 * dt; j.yaw += .12 * dt;
      if ((puff -= dt) <= 0) { puff = .045; fx.smoke(_a.set(j.x, j.y, j.z), 1.9); }
    } else {
      j.yaw += turn * DROP.turn * dt; j.roll += (-turn * .75 - j.roll) * (1 - Math.exp(-3 * dt));
    }
    j.x += Math.sin(j.yaw) * j.speed * dt; j.z -= Math.cos(j.yaw) * j.speed * dt;
    jet.group.position.set(j.x, j.y, j.z); jet.group.rotation.set(j.pitch, -j.yaw, j.roll);
    jet.flame.scale.setScalar(.85 + Math.random() * .3);
    if (j.state === 'hit' && j.y < groundY(j.x, j.z) + 1.2) { j.state = 'gone'; jet.group.visible = false; onCrash(new THREE.Vector3(j.x, groundY(j.x, j.z) + .3, j.z)); }
  }

  /** Yerden kalkan füze, uçağın HIT sn sonraki yerine. */
  function launch() {
    const x = j.x + Math.sin(j.yaw) * j.speed * HIT, z = j.z - Math.cos(j.yaw) * j.speed * HIT;
    _b.set(x, j.y, z); _a.set(x + Math.sin(j.yaw + .9) * 38, j.y - 84, z - Math.cos(j.yaw + .9) * 38);
    // fx.rocket sabit hızla gider: HIT saniyede varacak kadar yakından başlat
    _a.sub(_b).setLength(HIT * 55).add(_b);
    fx.rocket(_a, _b);
  }

  return {
    ready: jet.ready, jet: j, body: s,
    /** Shader derlensin diye açılışta bir kez görünür. */
    show(on, at) { jet.group.visible = chute.visible = on; if (on) { jet.group.position.copy(at); chute.position.copy(at); } },
    get stage() { return stage; }, get age() { return age; },
    /** Asker kokpitte görünmez, kanopi yarıyı geçince ortaya çıkar. */
    get out() { return stage === 'fall' || stage === 'chute' || (stage === 'climb' && time > DROP.open * .5); },
    start(x, z, yaw) {
      Object.assign(j, { x, y: groundY(x, z) + DROP.high, z, yaw, pitch: 0, roll: 0, speed: DROP.speed, vy: 0, state: 'fly' });
      stage = 'jet'; time = age = 0; dist = 18; rise = 4; slip.set(0, 0, 0);
      jet.lid(0); jet.group.visible = true; chute.visible = false;
    },
    jump() { if (stage === 'jet' && age > .6) { stage = 'climb'; time = 0; } },
    stop() { stage = 'done'; j.state = 'gone'; jet.group.visible = chute.visible = false; },
    /** input: { turn, gas, dive, yaw }. yaw: bakış (paraşütte gidiş yönü). true: yere bastı. */
    update(dt, { turn, gas, dive, yaw }) {
      time += dt; age += dt;
      if (stage === 'jet' && age > DROP.limit) this.jump();
      moveJet(dt, stage === 'jet' ? turn : 0);
      if (stage === 'jet' || stage === 'climb') {
        const k = stage === 'climb' ? smoothstep(time, 0, DROP.open) : 0;
        jet.lid(k);
        _a.set(0, -.15 + .5 * k, -5.2).applyEuler(jet.group.rotation).add(jet.group.position);
        Object.assign(s, { x: _a.x, y: _a.y, z: _a.z });
        if (stage === 'climb' && time > DROP.open) {
          stage = 'fall'; time = 0;
          // Sola ve yukarı: kuyruğun altından değil yanından geçsin
          Object.assign(s, { vx: Math.sin(j.yaw) * j.speed * .8 - Math.cos(j.yaw) * 7, vy: 4.5, vz: -Math.cos(j.yaw) * j.speed * .8 - Math.sin(j.yaw) * 7, spot: null });
          slip.set(focus.x - s.x, focus.y - s.y, focus.z - s.z);
          launch(); onJump();
        }
        return false;
      }
      if (j.state === 'fly' && (j.smoke = stage === 'fall' ? time : time + DROP.fall) >= HIT) { j.state = 'hit'; j.vy = 1; onHit(_a.set(j.x, j.y, j.z)); }
      let down = false;
      if (stage === 'fall') {
        s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        if (time > DROP.fall) { stage = 'chute'; time = 0; chute.visible = true; onOpen(); }
      } else down = glide(s, dt, { yaw, gas, dive, floor: groundY(s.x, s.z), fits });
      const full = 1 - (1 - clamp(time / .9, 0, 1)) ** 3;
      chute.position.set(s.x, s.y + 1.4, s.z);
      chute.scale.set(lerp(.1, 1, full), lerp(.7, 1, full), lerp(.1, 1, full));
      chute.quaternion.setFromUnitVectors(UP, _a.set(-s.vx * .012 + Math.sin(age * 1.3) * .04, 1, -s.vz * .012 + Math.cos(age * 1.1) * .04).normalize());
      if (down) { stage = 'done'; if (s.spot) { s.x = s.spot.x; s.z = s.spot.z; } chute.visible = false; }
      return down;
    },
    /** Uçak düşene kadar inmiş oyuncunun arkasında da işler. */
    drift(dt) { if (j.state !== 'gone') { if (j.state === 'fly') { j.state = 'hit'; onHit(_a.set(j.x, j.y, j.z)); } moveJet(dt, 0); } },
    /** Kameranın yeri. close: yere yaklaştıkça omuz kamerasına iner (0..1). */
    camera(dt, yaw, pitch) {
      const inside = stage === 'jet' || stage === 'climb', low = inside ? 0 : 1 - clamp((s.y - groundY(s.x, s.z)) / 12, 0, 1), k = 1 - Math.exp(-(stage === 'done' ? 30 : 3.2) * dt);
      dist += ((stage === 'jet' ? 18 : stage === 'climb' ? 7 : lerp(13, 3.1, low)) - dist) * k; rise += ((stage === 'jet' ? 2.4 : lerp(3.2, 1.85, low)) - rise) * k;
      if (stage === 'jet') focus.set(j.x, j.y, j.z);
      else if (stage === 'climb') focus.set(lerp(j.x, s.x, smoothstep(time, 0, DROP.open)), lerp(j.y, s.y, smoothstep(time, 0, DROP.open)), lerp(j.z, s.z, smoothstep(time, 0, DROP.open)));
      else { slip.multiplyScalar(Math.exp(-5 * dt)); focus.set(s.x + slip.x, s.y + slip.y, s.z + slip.z); }
      const flat = Math.cos(pitch) * dist;
      eye.set(focus.x - Math.sin(yaw) * flat, focus.y + rise - Math.sin(pitch) * dist, focus.z + Math.cos(yaw) * flat);
      eye.y = Math.max(eye.y, groundY(eye.x, eye.z) + .5);
      return eye;
    },
  };
}
