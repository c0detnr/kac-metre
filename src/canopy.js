// Kubbenin görünüşü: açılırken ip gibi uzar, tepeden dolar, uçarken dalgalanır, inince kumaş olarak yere çöker.
import * as THREE from 'three';
import { clamp, lerp } from './rules.js';

const GORES = 24, SUB = 4, ROWS = 10, COLS = GORES * SUB, R = 3.7, BELOW = 1.7; // dilim, dilim başına kolon, sıra · BELOW: eteğin kubbe ortasından aşağı payı
const CLOTH = { time: 9, fall: 3, wind: 3.6, loops: 5 };
const { smoothstep } = THREE.MathUtils;
const _u = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Vector3();

export function createCanopy() {
  const count = (ROWS + 1) * COLS, P = new Float32Array(count * 3), old = new Float32Array(count * 3), slack = new Float32Array(count);
  // Dilimler köşe paylaşmaz: dikişler keskin kalır
  const wide = SUB + 1, verts = GORES * wide * (ROWS + 1), node = new Uint16Array(verts), index = [], tone = [];
  const cloth = [new THREE.Color(0x4f4a38), new THREE.Color(0x433f30)];
  for (let g = 0, v = 0; g < GORES; g++) for (let row = 0; row <= ROWS; row++) for (let s = 0; s <= SUB; s++, v++) {
    node[v] = row * COLS + (g * SUB + s) % COLS;
    const seam = s === 0 || s === SUB ? .7 : 1, hem = row === ROWS ? .72 : row < 2 ? .85 : 1, c = cloth[(g * 7 % 5) > 2 ? 1 : 0].clone().multiplyScalar(.84 + .3 * Math.abs(Math.sin(g * 12.9 + Math.floor(row / 2) * 4.1)));
    tone.push(c.r * seam * hem, c.g * seam * hem, c.b * seam * hem);
    if (row < ROWS && s < SUB) { const a = v, b = v + wide; index.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const geo = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', at); geo.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); geo.setIndex(index); geo.computeVertexNormals();
  const cords = new THREE.BufferGeometry(), ends = new THREE.BufferAttribute(new Float32Array(GORES * 12 + 0), 3).setUsage(THREE.DynamicDrawUsage);
  cords.setAttribute('position', ends);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: THREE.DoubleSide }));
  const lines = new THREE.LineSegments(cords, new THREE.LineBasicMaterial({ color: 0x26271f, transparent: true, opacity: .8 }));
  mesh.frustumCulled = lines.frustumCulled = false; mesh.castShadow = true;
  const group = new THREE.Group(); group.add(mesh, lines); group.visible = false;

  // Kumaşın bağları: halka, boy, iki çapraz
  const links = [];
  for (let row = 0; row <= ROWS; row++) for (let c = 0; c < COLS; c++) {
    const i = row * COLS + c, right = row * COLS + (c + 1) % COLS;
    links.push(i, right);
    if (row < ROWS) links.push(i, i + COLS, i, right + COLS, right, i + COLS);
  }
  const rest = new Float32Array(links.length / 2);
  let mode = 'air', age = 0, heights = null, hx = 0, hy = 0, hz = 0, wx = 0, wz = 0;

  /** Dolu ya da yarı dolu kubbe, ip ekseninde. Noktalar bedene (grubun yerine) göredir. */
  function shape(rig, t) {
    _u.set(rig.cx - rig.x, rig.cy - rig.y, rig.cz - rig.z); const l = _u.length() || 1; _u.divideScalar(l);
    _f.set(Math.sin(rig.yaw), 0, -Math.cos(rig.yaw)).addScaledVector(_u, -_u.dot(_f)).normalize(); _s.crossVectors(_f, _u);
    const fill = Math.max(0, rig.fill), hot = clamp(Math.hypot(rig.vx, rig.vy, rig.vz) / 30, 0, 1), left = Math.max(0, -rig.turn), right = Math.max(0, rig.turn);
    const long = lerp(.25, 1, Math.min(1, rig.time / .5)); // torbadan çıkan kumaş
    for (let row = 0; row <= ROWS; row++) {
      const v = row / ROWS, p = lerp(.09, 1.7, v), f = clamp(fill * 1.75 - .75 * v, 0, 1.18), tight = 1 - Math.min(1, f);
      const round = R * Math.sin(p) * f, tall = R * .74 * Math.cos(p) * Math.min(f, 1) + tight * (R * 1.75 * (1 - v)) * long;
      for (let c = 0; c < COLS; c++) {
        const a = c / COLS * Math.PI * 2, k = c % SUB / SUB, belly = Math.sin(k * Math.PI), ca = Math.cos(a), sa = Math.sin(a);
        const wave = Math.sin(a * 5 + t * 23 - v * 7) * Math.sin(a * 2 - t * 17 + v * 4);
        const flap = wave * (tight * .22 * v + .05 * hot * v * v + .016 * v ** 4) + Math.sin(t * 3.1 + a * 2) * .035 * v;
        const rr = round * (1 + .075 * belly * v) + tight * (.1 + .16 * v * (1 + .7 * Math.sin(a * 3 + t * 9))) + flap;
        // Çekilen kumanda eteğin o yanını indirir
        const tug = v * v * ((sa > 0 ? right : left) * Math.abs(sa) * .55 + rig.brake * (.35 + .55 * Math.max(0, -ca)));
        const y = l - BELOW * Math.min(1, fill) + tall + (row === ROWS ? .2 * belly * Math.min(1, f) : 0) - tug + flap * .5;
        const fx = ca * rr, sx = sa * rr, i = (row * COLS + c) * 3;
        P[i] = _u.x * y + _f.x * fx + _s.x * sx; P[i + 1] = _u.y * y + _f.y * fx + _s.y * sx; P[i + 2] = _u.z * y + _f.z * fx + _s.z * sx;
      }
    }
  }

  function write() {
    const a = at.array, e = ends.array;
    for (let v = 0; v < verts; v++) { const i = node[v] * 3; a[v * 3] = P[i]; a[v * 3 + 1] = P[i + 1]; a[v * 3 + 2] = P[i + 2]; }
    at.needsUpdate = true; geo.computeVertexNormals();
    for (let g = 0; g < GORES; g++) { // etekten iki omuz kolonuna, oradan harnese
      const i = (ROWS * COLS + g * SUB) * 3, o = g * 12, side = Math.sin(g / GORES * Math.PI * 2) > 0 ? 1 : -1, live = mode === 'air' ? 1 : 0;
      const mx = hx + live * (_u.x * .75 + _s.x * side * .2), my = hy + live * (_u.y * .75 + _s.y * side * .2), mz = hz + live * (_u.z * .75 + _s.z * side * .2);
      e[o] = P[i]; e[o + 1] = P[i + 1]; e[o + 2] = P[i + 2]; e[o + 3] = mx; e[o + 4] = my; e[o + 5] = mz;
      e[o + 6] = mx; e[o + 7] = my; e[o + 8] = mz; e[o + 9] = hx + live * _s.x * side * .17; e[o + 10] = hy; e[o + 11] = hz + live * _s.z * side * .17;
    }
    ends.needsUpdate = true;
  }

  const N = 17, SPAN = 34; // zemin örneği: 34 m'lik karede 17×17
  const floor = (x, z) => {
    const u = clamp((x / SPAN + .5) * (N - 1), 0, N - 1.001), v = clamp((z / SPAN + .5) * (N - 1), 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = heights;
    return lerp(lerp(h[j * N + i], h[j * N + i + 1], a), lerp(h[j * N + N + i], h[j * N + N + i + 1], a), b);
  };
  function sag(dt) {
    age += dt; lines.material.opacity = Math.max(.12, .8 - age * 1.6); // gevşeyen ip göz önünü kesmesin
    const h = dt / 2;
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i < count; i++) {
        const o = i * 3, k = Math.exp(-slack[i] * h), g = floor(P[o], P[o + 2]) + .03 + .05 * (slack[i] - 2) * .2, low = P[o + 1] <= g + .02;
        let vx = (P[o] - old[o]) / h, vy = (P[o + 1] - old[o + 1]) / h, vz = (P[o + 2] - old[o + 2]) / h;
        const gx = low ? 0 : wx, gz = low ? 0 : wz, d = low ? .8 : k;
        vx = gx + (vx - gx) * d; vz = gz + (vz - gz) * d; vy = vy * k - 9.81 * h;
        const s = Math.hypot(vx, vy, vz), cap = s > 14 ? 14 / s : 1;
        old[o] = P[o]; old[o + 1] = P[o + 1]; old[o + 2] = P[o + 2];
        P[o] += vx * cap * h; P[o + 1] += vy * cap * h; P[o + 2] += vz * cap * h;
        if (P[o + 1] < g) P[o + 1] = g;
      }
      for (let loop = 0; loop < CLOTH.loops; loop++) for (let q = 0; q < rest.length; q++) {
        const a = links[q * 2] * 3, b = links[q * 2 + 1] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-5;
        if (l < rest[q]) continue; // kumaş uzamaz ama büzülür
        const m = (l - rest[q]) / l * .5; P[a] += x * m; P[a + 1] += y * m; P[a + 2] += z * m; P[b] -= x * m; P[b + 1] -= y * m; P[b + 2] -= z * m;
      }
    }
    const i = ROWS * COLS * 3, dx = P[i] - hx, dz = P[i + 2] - hz, l = Math.hypot(dx, dz); // çözülen harnes ipin peşinden sürüklenir
    if (l > 5.5) { hx += dx / l * (l - 5.5); hz += dz / l * (l - 5.5); }
    hy = Math.max(floor(hx, hz) + .04, hy - 3.5 * dt);
  }

  return {
    group, get mode() { return mode; },
    /** Uçuşta her karede. */
    fly(rig, t) { mode = 'air'; lines.material.opacity = .8; hx = hy = hz = 0; group.visible = true; group.position.set(rig.x, rig.y, rig.z); shape(rig, t); write(); },
    /** Yere basınca: kubbe boşalır, rüzgâr yönüne devrilir. */
    release(rig, groundY, yaw) {
      const q = { ...rig, fill: 1, turn: 0, brake: 0, time: 9 };
      shape(q, 0);
      for (let k = 0; k < rest.length; k++) { const a = links[k * 2] * 3, b = links[k * 2 + 1] * 3; rest[k] = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); }
      shape(rig, 0); mode = 'cloth'; age = 0;
      wx = Math.sin(yaw) * CLOTH.wind; wz = -Math.cos(yaw) * CLOTH.wind;
      const { x, y, z } = group.position; heights = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights[j * N + i] = groundY(x + (i / (N - 1) - .5) * SPAN, z + (j / (N - 1) - .5) * SPAN) - y;
      for (let i = 0; i < count; i++) { // düzensiz direnç: bir yanı önce söner
        const a = i % COLS / COLS * Math.PI * 2, v = Math.floor(i / COLS) / ROWS, o = i * 3;
        slack[i] = 2.6 + 1.3 * Math.sin(a + 1) + .8 * Math.sin(a * 3 + v * 5) + (1 - v) * 1.2;
        old[o] = P[o] - rig.ux * dtRest; old[o + 1] = P[o + 1] - rig.uy * dtRest; old[o + 2] = P[o + 2] - rig.uz * dtRest;
      }
    },
    /** Yerdeki kumaş; durulunca bedava. */
    settle(dt) { if (mode === 'cloth' && age < CLOTH.time) { sag(Math.min(dt, 1 / 30)); write(); } },
    hide() { group.visible = false; mode = 'air'; },
  };
}
const dtRest = 1 / 120;
