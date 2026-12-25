import * as THREE from 'three';

// Bütün efektler: 6 çizim, hepsi sabit havuz. Duman, toprak, kan ve kovan sahne ışığını alır;
// yalnızca alev, kıvılcım ve iz mermisi kendi ışığını verir (toplamalı).

const GRAVITY = 9.8;
const CAP = { puffs: 440, glows: 260, bits: 420, drops: 260, casings: 70, decals: 140 };
const WIND = 0.35; // dumanın sürüklenme hızı (m/sn, +x)
const DEBRIS_LIFE = 14; // yerde kalan kırıntının ömrü (sn)
const TRACER_SPEED = 260, ROCKET_SPEED = 65;
const BLOOD = [0.062, 0.0032, 0.0022];

// Malzeme renkleri: kırıntı ve toz (doğrusal)
const COLORS = {
  wood: { bit: [0.27, 0.19, 0.105], dust: [0.15, 0.125, 0.095] },
  sandbag: { bit: [0.165, 0.13, 0.082], dust: [0.15, 0.125, 0.085] },
  concrete: { bit: [0.2, 0.195, 0.18], dust: [0.16, 0.157, 0.148] },
  mud: { bit: [0.062, 0.047, 0.033], dust: [0.075, 0.06, 0.045] },
  log: { bit: [0.25, 0.175, 0.1], dust: [0.12, 0.1, 0.075] },
  metal: { bit: [0.1, 0.1, 0.1], dust: [0.1, 0.1, 0.1] },
  flesh: { bit: [0.075, 0.008, 0.006], dust: [0.075, 0.01, 0.008] },
};
COLORS.trunk = COLORS.log;

const NOISE = /* glsl */`
float fxHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fxNoise(vec2 p){ p += 60.; vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(fxHash(i),fxHash(i+vec2(1,0)),f.x),mix(fxHash(i+vec2(0,1)),fxHash(i+vec2(1,1)),f.x),f.y); }
float fxFbm(vec2 p){ return fxNoise(p)*.53 + fxNoise(p*2.1+7.)*.29 + fxNoise(p*4.3+3.)*.18; }
`;

const rand = (a, b) => a + Math.random() * (b - a);
const spread = (a) => (Math.random() - 0.5) * 2 * a;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _c = new THREE.Color();
const RIGHT = new THREE.Vector3(1, 0, 0);

/** Halka havuz: dolunca en eskisinin yerini verir. */
function ring(cap, make) {
  const items = Array.from({ length: cap }, () => ({ on: false, ...make() }));
  let next = 0;
  return { items, take() { const o = items[next]; next = (next + 1) % cap; o.on = true; o.age = 0; return o; }, clear() { for (const o of items) o.on = false; } };
}

/** Örnek başına üç vec4 taşıyan tek çizimlik kareler. */
function quadMesh(cap, material, order) {
  const plane = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  geo.setAttribute('normal', plane.attributes.normal);
  const attrs = ['aPos', 'aShape', 'aColor', 'aDir'].map((name) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  });
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  let n = 0;
  return {
    mesh,
    begin() { n = 0; },
    push(x, y, z, seed, w, h, rot, type, r, g, b, a, dx, dy, dz, extra) {
      const k = n++ * 4, [P, S, C, D] = attrs;
      P.array[k] = x; P.array[k + 1] = y; P.array[k + 2] = z; P.array[k + 3] = seed;
      S.array[k] = w; S.array[k + 1] = h; S.array[k + 2] = rot; S.array[k + 3] = type;
      C.array[k] = r; C.array[k + 1] = g; C.array[k + 2] = b; C.array[k + 3] = a;
      D.array[k] = dx; D.array[k + 1] = dy; D.array[k + 2] = dz; D.array[k + 3] = extra;
    },
    end() {
      geo.instanceCount = n;
      if (n) for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    },
  };
}

const QUAD_ATTRS = 'attribute vec4 aPos, aShape, aColor, aDir; varying vec2 vQ; varying vec4 vCol; varying vec3 vMisc;';

// Kameraya dönük, sahne ışığını alan toz ve duman
function puffMaterial() {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = `${QUAD_ATTRS}\n${s.vertexShader}`.replace('#include <begin_vertex>', /* glsl */`
      vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float cr = cos(aShape.z), sr = sin(aShape.z);
      vec2 qp = mat2(cr, sr, -sr, cr) * (position.xy * aShape.xy);
      vec3 transformed = aPos.xyz + camR * qp.x + camU * qp.y;
      vQ = position.xy * 2.; vCol = aColor; vMisc = vec3(aPos.w, aShape.w, transformed.y - aDir.w);
      vCol.a *= smoothstep(.7, 2.6, distance(cameraPosition, aPos.xyz)); // kameraya giren duman ekranı kapatmasın
      vRot = vec2(cr, sr);
    `).replace('void main() {', 'varying vec2 vRot;\nvoid main() {');
    s.fragmentShader = `varying vec2 vQ, vRot; varying vec4 vCol; varying vec3 vMisc;\n${NOISE}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */`
        float rr = length(vQ), fb = fxFbm(vQ * 1.7 + vMisc.x * 40.);
        float body = smoothstep(1., .15, rr + (fb - .5) * 1.1);
        float wisp = smoothstep(vMisc.y * .55, vMisc.y * .55 + .45, fb + .18); // yaşlandıkça tel tel dağılır
        diffuseColor = vec4(vCol.rgb * (.7 + .6 * fb), vCol.a * body * wisp * smoothstep(1., .8, rr) * smoothstep(-.02, .22, vMisc.z));
        if (diffuseColor.a < .003) discard;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        vec2 nq = mat2(vRot.x, vRot.y, -vRot.y, vRot.x) * (vQ + (fb - .5) * .8);
        normal = normalize(vec3(nq * .75, .8));`);
  };
  m.customProgramCacheKey = () => 'fx-puff';
  return m;
}

// type 0: çizgi (kıvılcım/iz), 1: namlu alevi, 2: ateş topu, 3: yanan yerin alev dili. aDir.w 1: namlu
function glowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`${QUAD_ATTRS}
      void main() {
        vec3 dir = normalize(aDir.xyz), toCam = normalize(cameraPosition - aPos.xyz);
        vec3 side = normalize(cross(toCam, dir) + vec3(0., 1e-4, 0.));
        if (aShape.w > 1.5) { dir = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); side = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); }
        float dist = length(cameraPosition - aPos.xyz), gain = 1.;
        vec2 size = aShape.xy;
        if (aShape.w < .5) size = max(size, vec2(dist * .004, dist * .0016)); // uzak iz mermisi pikselin altına inmesin
        // Namlu alevi: kameraya yakınken küçülür ve kısılır; namlu ucuna tam arkadan bakınca yassı alev kaybolur
        if (aDir.w > .5) { float k = smoothstep(.8, 6., dist); size *= mix(.38, 1.25, k); gain = mix(.4, 1., k); }
        if (abs(aShape.w - 1.) < .5) gain *= smoothstep(.12, .5, length(cross(toCam, dir)));
        vec3 p = aPos.xyz + dir * position.x * size.x + side * position.y * size.y;
        vQ = position.xy * 2.; vCol = aColor; vCol.a *= gain; vMisc = vec3(aPos.w, aShape.w, aShape.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`varying vec2 vQ; varying vec4 vCol; varying vec3 vMisc; ${NOISE}
      void main() {
        float a; vec3 c = vCol.rgb;
        if (vMisc.y < .5) { // çizgi: baş (+x) parlak, kuyruk söner
          a = pow(max(0., 1. - abs(vQ.y)), 2.5) * smoothstep(-1., .8, vQ.x) * smoothstep(1., .9, vQ.x);
        } else if (vMisc.y < 1.5) { // alev: namludan ileri açılan, yırtık dil
          float x = vQ.x * .5 + .5, n = fxFbm(vec2(x * 3. - vMisc.x * 9., vQ.y * 2.2 + vMisc.x * 31.));
          float w = .10 + .62 * sqrt(x) * (1. - x * .72);
          a = smoothstep(1., .1, abs(vQ.y) / w + (n - .38) * 1.7) * smoothstep(1., .35, x + (n - .5) * .7) * smoothstep(0., .04, x);
          c = mix(c, vec3(1., .82, .55) * dot(c, vec3(.5)), smoothstep(.45, .95, a) * (1. - x));
        } else if (vMisc.y > 2.5) { // alev dili: aşağıda dolgun, yukarıda yırtılan
          float y = vQ.y * .5 + .5, n = fxFbm(vec2(vQ.x * 1.6 + vMisc.x * 40., y * 2.2 - vMisc.z * 2.6));
          a = smoothstep(.75, .1, abs(vQ.x + (n - .5) * .8 * y) * (1. + y * .9 + 1.6 * smoothstep(.35, 0., y)) + (n - .42) * 1.1 * (.4 + y)) * smoothstep(1., .45, y) * smoothstep(.02, .3, y);
          a *= smoothstep(0., .15, vMisc.z) * smoothstep(1., .5, vMisc.z);
          c *= mix(vec3(.8, .17, .03), vec3(1.2, .72, .3), smoothstep(.35, .95, a));
        } else { // ateş topu: soğudukça kararan köpük
          float r = length(vQ), n = fxFbm(vQ * 2.1 + vMisc.x * 50.);
          float heat = smoothstep(1.05, .0, r + (n - .45) * 1.5) - vMisc.z * .75;
          a = smoothstep(.0, .4, heat) * smoothstep(1., .75, r);
          c *= mix(vec3(.75, .16, .03), vec3(1.25, .95, .55), smoothstep(.15, .8, heat));
        }
        gl_FragColor = vec4(c * a * vCol.a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Zemine yatan izler. type 0: kan, 1: krater
function decalMaterial() {
  const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = `${QUAD_ATTRS}\n${s.vertexShader}`
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(-aDir.x, 1., -aDir.z));')
      .replace('#include <begin_vertex>', /* glsl */`
        float cr = cos(aShape.z), sr = sin(aShape.z);
        vec2 qp = mat2(cr, sr, -sr, cr) * (position.xy * aShape.xy);
        vec3 transformed = aPos.xyz + vec3(qp.x, qp.x * aDir.x - qp.y * aDir.z, -qp.y);
        vQ = position.xy * 2.; vCol = aColor; vMisc = vec3(aPos.w, aShape.w, aDir.y);`);
    s.fragmentShader = `varying vec2 vQ; varying vec4 vCol; varying vec3 vMisc; float fxRough = 1.;\n${NOISE}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */`
        float rr = length(vQ), sd = vMisc.x * 70., al;
        if (vMisc.y < .5) {
          float edge = fxFbm(vQ * 2.3 + sd) * .9 + fxNoise(vQ * 9. + sd) * .22;
          al = smoothstep(.62, .5, rr * .75 + (edge - .5) * .95);
          vec2 cell = floor(vQ * 7.), sub = fract(vQ * 7.) - .5; // çevreye sıçrayan damlacıklar
          float h = fxHash(cell + floor(sd));
          al = max(al, step(.8, h) * smoothstep(.36 * h, .2 * h, length(sub + (h - .9) * 2.)) * smoothstep(1., .6, rr));
          diffuseColor.rgb = vCol.rgb * mix(.85, .5, al * smoothstep(.8, .1, rr));
          fxRough = mix(.8, .36, al);
        } else {
          float n = fxFbm(vQ * 3. + sd), ray = fxNoise(vec2(atan(vQ.y, vQ.x) * 4., sd));
          al = smoothstep(1., .25, rr + (n - .5) * .5 + (ray - .5) * .55);
          diffuseColor.rgb = vCol.rgb * mix(.45, 1.5, smoothstep(.25, .75, rr + (n - .5) * .3));
          fxRough = 1.;
        }
        diffuseColor.a = al * vCol.a;
        if (diffuseColor.a < .01) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fxRough;');
  };
  m.customProgramCacheKey = () => 'fx-decal';
  return m;
}

function shardGeometry() {
  const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.5 + 0.75 * Math.abs(Math.sin(p.getX(i) * 37 + p.getY(i) * 91 + p.getZ(i) * 53));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

export function createFx(scene, { groundY, onStone }) {
  const delayed = [];
  let wind = WIND;
  const puffQ = quadMesh(CAP.puffs, puffMaterial(), 5), glowQ = quadMesh(CAP.glows, glowMaterial(), 6), decalQ = quadMesh(CAP.decals, decalMaterial(), 1);
  const solid = (geo, mat, cap) => {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, _c.set(1, 1, 1)); // renk tamponu baştan olsun, sonradan shader derlenmesin
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const bitMesh = solid(shardGeometry(), new THREE.MeshLambertMaterial(), CAP.bits);
  const dropMesh = solid(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ roughness: 0.28 }), CAP.drops);
  const caseGeo = new THREE.LatheGeometry([[0, -0.5], [0.5, -0.5], [0.5, -0.44], [0.42, -0.42], [0.5, -0.38], [0.48, 0.26], [0.3, 0.36], [0.3, 0.5], [0.22, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 7).rotateZ(-Math.PI / 2);
  const caseMesh = solid(caseGeo, new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.55, side: THREE.DoubleSide }), CAP.casings);
  decalQ.mesh.receiveShadow = true;
  scene.add(puffQ.mesh, glowQ.mesh, decalQ.mesh);

  const vec = () => new THREE.Vector3(), rgb = () => [0, 0, 0];
  const puffs = ring(CAP.puffs, () => ({ p: vec(), v: vec(), c: rgb(), s0: 0, s1: 0, life: 1, a: 1, rot: 0, spin: 0, drag: 1, rise: 0, fall: 0, seed: 0, floor: 0, stretch: 1 }));
  const glows = ring(CAP.glows, () => ({ p: vec(), v: vec(), d: vec(), c: rgb(), w: 0, h: 0, type: 0, life: 1, gain: 1, g: 0, near: 0, seed: 0 }));
  const body = () => ({ p: vec(), v: vec(), r: vec(), w: vec(), s: vec(), c: rgb(), life: 1, still: false });
  const bits = ring(CAP.bits, body), casings = ring(CAP.casings, body), drops = ring(CAP.drops, body);
  const decals = ring(CAP.decals, () => ({ p: vec(), w: 0, h: 0, rot: 0, type: 0, c: rgb(), a: 1, slopeX: 0, slopeZ: 0, seed: 0 }));
  let decalsDirty = true;

  function puff(p, c, s0, s1, life, a) {
    const o = puffs.take();
    o.p.copy(p); o.v.set(0, 0, 0); o.c[0] = c[0]; o.c[1] = c[1]; o.c[2] = c[2];
    o.s0 = s0; o.s1 = s1; o.life = life; o.a = a; o.rot = Math.random() * 6.28; o.spin = spread(0.4);
    o.drag = 2.5; o.rise = 0; o.fall = 0; o.stretch = 1; o.seed = Math.random(); o.floor = groundY(p.x, p.z);
    return o;
  }
  function glow(p, d, type, w, h, life, r, g, b, gain) {
    const o = glows.take();
    o.p.copy(p); o.d.copy(d); o.v.set(0, 0, 0); o.type = type; o.w = w; o.h = h; o.life = life; o.gain = gain; o.g = 0; o.near = 0; o.seed = Math.random();
    o.c[0] = r; o.c[1] = g; o.c[2] = b;
    return o;
  }
  function spark(p, dx, dy, dz, speed) {
    _v.set(dx, dy, dz).normalize();
    const o = glow(p, _v, 0, 0.05, 0.012, rand(0.12, 0.4), 1, 0.52, 0.18, rand(1.5, 4));
    o.v.copy(_v).multiplyScalar(speed); o.g = GRAVITY;
    return o;
  }
  function bit(p, material, size) {
    const o = bits.take(), c = COLORS[material].bit, tone = rand(0.6, 1.2);
    o.stone = false; o.p.copy(p); o.still = false; o.life = rand(0.6, 1) * DEBRIS_LIFE;
    o.c[0] = c[0] * tone; o.c[1] = c[1] * tone; o.c[2] = c[2] * tone;
    if (material === 'wood' || material === 'log' || material === 'trunk') o.s.set(size * rand(1.8, 6), size * rand(0.2, 0.45), size * rand(0.25, 0.6));
    else o.s.set(size * rand(0.6, 1.3), size * rand(0.5, 1), size * rand(0.6, 1.2));
    o.r.set(rand(0, 6), rand(0, 6), rand(0, 6)); o.w.set(spread(14), spread(14), spread(14));
    return o;
  }
  function drop(p, size) {
    const o = drops.take(), tone = rand(0.7, 1.3);
    o.p.copy(p); o.still = false; o.life = 4; o.s.setScalar(size);
    o.c[0] = BLOOD[0] * tone; o.c[1] = BLOOD[1] * tone; o.c[2] = BLOOD[2] * tone;
    return o;
  }
  function decal(x, z, type, w, h, c, a) {
    const o = decals.take(), y = groundY(x, z);
    o.p.set(x, y + 0.012, z); o.type = type; o.w = w; o.h = h; o.a = a; o.rot = rand(0, 6.28); o.seed = Math.random();
    o.slopeX = (groundY(x + 0.1, z) - groundY(x - 0.1, z)) / 0.2; o.slopeZ = (groundY(x, z + 0.1) - groundY(x, z - 0.1)) / 0.2;
    o.c[0] = c[0]; o.c[1] = c[1]; o.c[2] = c[2];
    decalsDirty = true;
    return o;
  }
  // Aynı yere düşen damla yeni iz açmaz, birikintiyi büyütür.
  function stain(x, z, size) {
    for (const o of decals.items) {
      if (!o.on || o.type !== 0) continue;
      const dx = o.p.x - x, dz = o.p.z - z;
      if (dx * dx + dz * dz > o.w * o.w * 0.12) continue;
      if (o.w < 0.7) { o.w = Math.min(0.7, o.w + size * 0.16); o.h = Math.min(0.6, o.h + size * 0.13); decalsDirty = true; }
      return;
    }
    decal(x, z, 0, size, size * rand(0.55, 0.9), BLOOD, 0.93);
  }

  function muzzle(pos, dir) {
    glow(pos, dir, 1, rand(0.42, 0.62), rand(0.2, 0.3), 0.05, 1, 0.55, 0.2, 5).near = 1;
    glow(pos, dir, 1, rand(0.2, 0.3), rand(0.26, 0.38), 0.04, 1, 0.68, 0.36, 5).near = 1;
    glow(pos, dir, 2, 0.34, 0.34, 0.05, 1, 0.72, 0.4, 2.6).near = 1;
    for (let i = 0; i < 3; i++) spark(pos, dir.x + spread(0.25), dir.y + spread(0.25), dir.z + spread(0.25), rand(3, 9)).life *= 0.35;
    for (let i = 0; i < 3; i++) {
      const o = puff(pos, [0.2, 0.2, 0.2], 0.08, rand(0.4, 0.75), rand(0.7, 1.5), 0.2);
      o.v.copy(dir).multiplyScalar(rand(1, 5)); o.v.y += rand(0, 0.3); o.drag = 5; o.rise = 0.25;
    }
  }

  function casing(pos, dir) {
    const o = casings.take();
    o.p.copy(pos); o.still = false; o.life = Infinity; o.s.set(0.045, 0.0105, 0.0105);
    o.c[0] = 0.36; o.c[1] = 0.23; o.c[2] = 0.085;
    o.v.copy(dir).normalize().multiplyScalar(rand(1.8, 2.8)); o.v.y += rand(0.8, 1.5); o.v.z += rand(0, 0.7);
    o.r.set(0, 0, 0); o.w.set(spread(6), spread(10), rand(15, 32));
  }

  function tracer(from, to, sky = false) {
    _v.subVectors(to, from);
    const len = _v.length();
    if (len < 0.5) return;
    _v.divideScalar(len);
    const tail = Math.min(sky ? 11 : 4, len * 0.5);
    const o = glow(from, _v, 0, tail, sky ? .16 : .028, (len - tail) / TRACER_SPEED + 0.012, 1, 0.6, 0.3, 2.6);
    o.p.addScaledVector(_v, tail / 2); // kare ortalıdır; başı `to`yu aşmaz
    o.v.copy(_v).multiplyScalar((len - tail) / o.life);
  }

  function impact(pos, dir, material) {
    if (material === 'flesh') { blood(pos, dir, 0.4); return; }
    const dust = COLORS[material].dust, up = material === 'mud' ? 1 : 0.35;
    const back = material === 'mud' ? 0.25 : 1; // kırıntı merminin geldiği yana saçılır
    const n = { wood: 7, log: 7, trunk: 7, sandbag: 9, concrete: 8, mud: 10, metal: 0 }[material];
    for (let i = 0; i < n; i++) {
      const o = bit(pos, material, { wood: 0.022, log: 0.024, trunk: 0.024, sandbag: 0.012, concrete: 0.022, mud: 0.03 }[material] * rand(0.5, 1.4));
      o.v.set(-dir.x * back * rand(0.5, 3.6) + spread(0.9), rand(0.2, 2.4) * (0.6 + up), -dir.z * back * rand(0.5, 3.6) + spread(0.9));
    }
    const thick = { wood: 0.22, log: 0.24, trunk: 0.24, sandbag: 0.4, concrete: 0.46, mud: 0.4, metal: 0.1 }[material];
    for (let i = 0; i < 4; i++) {
      const o = puff(pos, dust, 0.07, rand(0.35, 0.7), rand(0.5, 1.4), thick);
      o.v.set(-dir.x * back * rand(0.4, 2.6), rand(0.2, 1.4) * (0.5 + up * 1.3), -dir.z * back * rand(0.4, 2.6) + spread(0.5)); o.drag = 4; o.fall = material === 'sandbag' || material === 'mud' ? 0.5 : 0;
    }
    const sparks = material === 'metal' ? 9 : material === 'concrete' && Math.random() < 0.5 ? 3 : 0;
    for (let i = 0; i < sparks; i++) spark(pos, -dir.x + spread(0.9), rand(-0.3, 1), -dir.z + spread(0.8), rand(3, 9));
  }

  function chunk(pos, material, count) {
    const n = Math.min(26, material === 'sandbag' ? count * 3 : Math.ceil(count * 1.3));
    const leak = material === 'sandbag' && count === 1; // delikten akan ince kum
    for (let i = 0; i < n; i++) {
      _p.set(pos.x + spread(leak ? 0.012 : 0.12), pos.y + spread(leak ? 0.02 : 0.1), pos.z + spread(leak ? 0.01 : 0.14));
      const o = bit(_p, material, { wood: 0.034, log: 0.036, trunk: 0.036, sandbag: 0.014, concrete: 0.045, mud: 0.045, metal: 0.02, flesh: 0.04 }[material] * rand(0.4, 1.3));
      if (leak) { o.v.set(spread(0.12), rand(-0.6, 0), rand(0.15, 0.35)); o.life *= 0.4; }
      else o.v.set(spread(1.9), rand(0.2, 2.6), spread(1.4));
    }
    if (count > 1) {
      _p.copy(pos);
      const o = puff(_p, COLORS[material].dust, 0.18, rand(0.6, 1) + Math.min(1, count * 0.03), rand(0.9, 2), material === 'sandbag' || material === 'concrete' ? 0.42 : 0.2);
      o.v.set(spread(0.4), rand(-0.2, 0.4), spread(0.3)); o.fall = 0.25;
    } else if (leak && Math.random() < 0.3) {
      const o = puff(pos, COLORS.sandbag.dust, 0.04, 0.2, 0.7, 0.22);
      o.v.set(0, -0.8, 0.1); o.fall = 1;
    }
  }

  function blood(pos, dir, amount) {
    const n = Math.min(46, Math.round(12 + 28 * amount));
    for (let i = 0; i < n; i++) {
      const o = drop(pos, rand(0.008, 0.034) * (Math.random() < 0.15 ? 1.7 : 1)), k = Math.random();
      // Çoğu merminin gidişine, azı geri; ağır damlalar yavaş
      const f = Math.random() < 0.75 ? rand(0.6, 4.6) : -rand(0.3, 1.6);
      o.v.set(dir.x * f + spread(0.5), dir.y * f + rand(-0.4, 2.3) * (0.4 + k), dir.z * f + spread(0.9));
    }
    for (let i = 0; i < 2 + amount * 2; i++) {
      const o = puff(pos, [0.075, 0.007, 0.005], 0.06, rand(0.25, 0.55), rand(0.2, 0.45), 0.62);
      o.v.copy(dir).multiplyScalar(rand(0.3, 2.4)); o.v.y += spread(0.4); o.drag = 6; o.fall = 1.5;
    }
  }

  function drip(pos) {
    const o = drop(pos, rand(0.012, 0.024));
    o.v.set(spread(0.12), rand(-0.3, 0), spread(0.1));
  }

  function smoke(pos, size) {
    const o = puff(pos, [0.1, 0.1, 0.1], size * 0.45, size * 2, rand(4, 8), 0.34);
    o.p.x += spread(size * 0.25); o.v.set(spread(0.2), rand(0.2, 0.6), spread(0.15)); o.drag = 0.6; o.rise = 0.35;
  }

  function explosion(pos, size) {
    delayed.push({ pos:pos.clone(), size, wait:.068, ground:pos.y-groundY(pos.x,pos.z) < size*.8 });
    for (let i = 0; i < 7; i++) {
      _p.set(pos.x + spread(0.45) * size, pos.y + rand(0.45, 1.05) * size, pos.z + rand(0.1, 0.5) * size);
      const o = glow(_p, RIGHT, 2, size * rand(0.9, 1.9), 0, rand(0.12, 0.34), 1, 0.62, 0.32, 1.7);
      o.h = o.w; o.v.set(spread(2), rand(0.5, 4), 0);
    }
    for (let i = 0; i < 16; i++) spark(pos, spread(1), rand(0.1, 1.4), spread(0.8), rand(5, 17) * Math.sqrt(size));
  }
  function eject({pos, size, ground}) {
    const y = groundY(pos.x,pos.z), dirt = COLORS.mud.dust;
    if (ground) {
      for (let i=0; i<10; i++) {
        const o = bit(pos, 'concrete', rand(.025,.075));
        o.v.set(spread(2.7),rand(11,18),spread(2.5));
        o.stone = true;
      }
      // Yukarı fışkıran toprak: ince uzun sütunlar + topaklar
      for (let i = 0; i < 22; i++) {
        const lean = spread(1), k = 1 - Math.abs(lean);
        const deep = spread(0.8);
        _p.set(pos.x + lean * 0.35 * size, y + 0.1, pos.z + deep * 0.35 * size);
        const o = puff(_p, dirt, 0.3 * size, rand(0.7, 1.4) * size, rand(0.9, 1.9), 0.95);
        o.v.set(lean * 4.5, rand(3, 6) + k * rand(2, 8), deep * 3.5).multiplyScalar(Math.sqrt(size));
        o.drag = 1.5; o.fall = 8; o.stretch = rand(1.8, 3.2); o.rot = Math.atan2(o.v.y, o.v.x) - Math.PI / 2; o.spin = 0;
      }
      for (let i = 0; i < 80; i++) {
        const lean = spread(1);
        _p.set(pos.x + lean * 0.4 * size, y + 0.08, pos.z + spread(0.4) * size);
        const o = bit(_p, 'mud', (0.015 + 0.08 * Math.random() ** 2.5) * (0.6 + 0.4 * size));
        o.v.set(lean * 5, rand(2, 11) * (1.15 - Math.abs(lean) * 0.6), spread(4.5)).multiplyScalar(Math.sqrt(size));
      }
      for (let i = 0; i < 8; i++) { // yere yayılan toz halkası
        _p.set(pos.x, y + 0.2, pos.z);
        const o = puff(_p, dirt, 0.5 * size, rand(1.4, 2.2) * size, rand(1.6, 3), 0.5);
        { const a = (i / 8) * 6.28 + spread(0.4), v = rand(2, 6) * size; o.v.set(Math.cos(a) * v, rand(0, 0.5), Math.sin(a) * v); } o.drag = 2.6;
      }
      decal(pos.x, pos.z, 1, size * 2.8, size * 2.5, [0.028, 0.021, 0.016], 0.94);
    }
    for (let i = 0; i < 12; i++) {
      _p.set(pos.x + spread(0.5) * size, pos.y + rand(0.2, 1) * size, pos.z + spread(0.4) * size);
      const o = puff(_p, [0.062, 0.058, 0.053], 0.6 * size, rand(1.6, 2.9) * size, rand(5, 11), 0.75);
      o.v.set(spread(1.3), rand(0.3, 3) * Math.sqrt(size), spread(0.6)); o.drag = 1.5; o.rise = rand(0.08, 0.3);
    }
  }

  const fires = ring(10, () => ({ p: vec(), size: 1, left: 0, flame: 0, soot: 0 }));
  /** Yanan yer: alev, kor ve kara duman. Işığı oyun verir. */
  function burn(pos, size, duration) {
    const o = fires.take();
    o.p.copy(pos); o.size = size; o.left = duration; o.flame = o.soot = 0;
  }
  function stepFires(dt) {
    for (const o of fires.items) {
      if (!o.on) continue;
      if ((o.left -= dt) <= 0) { o.on = false; continue; }
      const s = o.size * Math.min(1, 0.35 + o.left * 0.25); // sönerken küçülür
      for (o.flame -= dt; o.flame < 0; o.flame += 0.07) {
        const h = s * rand(0.7, 1.5), f = glow(_p.set(o.p.x + spread(0.38) * s, o.p.y + h * 0.42, o.p.z + spread(0.25) * s), RIGHT, 3, h * 0.62, h, rand(0.4, 0.75), 1, 0.62, 0.32, 1.15);
        f.v.set(WIND * 0.6, 0.5 * s, 0);
        if (Math.random() < 0.18) { spark(_p, spread(0.5), 1, spread(0.5), rand(1, 3)).g = 1.5; }
      }
      for (o.soot -= dt; o.soot < 0; o.soot += 0.32) {
        const q = puff(_p.set(o.p.x + spread(0.2) * s, o.p.y + s * 1.1, o.p.z + spread(0.2) * s), [0.022, 0.021, 0.02], s * 0.5, s * rand(1.8, 3), rand(3.5, 6), 0.55);
        q.v.set(spread(0.2), rand(0.9, 1.5), spread(0.2)); q.drag = 0.5; q.rise = 0.7;
      }
    }
  }

  const rockets = ring(4, () => ({ p: vec(), v: vec(), left: 0, trail: 0 }));
  /** Roket gövdesi ışığı ve duman izi; varış süresini (sn) döndürür, patlamayı oyun yapar. */
  function rocket(from, to) {
    const o = rockets.take();
    o.v.subVectors(to, from);
    const time = o.v.length() / ROCKET_SPEED;
    o.p.copy(from); o.v.normalize(); o.left = time; o.trail = 0;
    glow(from, o.v, 2, 0.6, 0.6, 0.09, 1, 0.7, 0.4, 2).near = 1;
    for (let i = 0; i < 6; i++) { // geri tepme dumanı
      const q = puff(from, [0.17, 0.165, 0.155], 0.2, rand(0.8, 1.5), rand(1, 2.2), 0.4);
      q.v.copy(o.v).multiplyScalar(-rand(1, 6)); q.v.x += spread(1.5); q.drag = 4; q.rise = 0.2;
    }
    o.v.multiplyScalar(ROCKET_SPEED);
    return time;
  }
  function stepRockets(dt) {
    for (const o of rockets.items) {
      if (!o.on) continue;
      const step = Math.min(dt, o.left);
      for (let d = o.trail; d < step; d += 0.011) { // ~0.7 m'de bir duman
        const q = puff(_p.copy(o.p).addScaledVector(o.v, d), [0.15, 0.147, 0.14], 0.14, rand(0.5, 0.95), rand(1.2, 2.6), 0.42);
        q.v.set(spread(0.3), spread(0.3), spread(0.3)); q.rise = 0.12;
        o.trail = d + 0.011;
      }
      o.trail = Math.max(0, o.trail - step);
      o.p.addScaledVector(o.v, step);
      if ((o.left -= dt) <= 0) { o.on = false; continue; }
      _v.copy(o.v).normalize();
      glow(o.p, _v, 2, 0.34, 0.34, 0.03, 1, 0.66, 0.34, 3);
      glow(o.p, _v, 0, 1.1, 0.09, 0.03, 1, 0.6, 0.28, 3);
    }
  }

  function stepBodies(pool, mesh, dt, onLand) {
    let n = 0;
    for (const o of pool.items) {
      if (!o.on) continue;
      o.age += dt;
      if (o.age > o.life) { o.on = false; continue; }
      if (!o.still) {
        o.v.y -= GRAVITY * dt;
        o.p.addScaledVector(o.v, dt);
        o.r.addScaledVector(o.w, dt);
        const y = groundY(o.p.x, o.p.z) + Math.min(o.s.y, o.s.z) * 0.4;
        if (o.p.y < y && o.v.y < 0) { o.p.y = y; if (onLand(o)) { o.on = false; continue; } }
      }
      const fade = Math.min(1, (o.life - o.age) * 1.2); // sönmeden önce çamura gömülür gibi küçülür
      if (pool === drops) { // hızı yönünde uzayan damla
        const speed = o.v.length();
        _q.setFromUnitVectors(RIGHT, _v.copy(o.v).divideScalar(speed || 1));
        _s.set(o.s.x * (1 + Math.min(4, speed * 0.55)), o.s.y, o.s.z);
      } else { _q.setFromEuler(_e.set(o.r.x, o.r.y, o.r.z)); _s.copy(o.s).multiplyScalar(fade); }
      _m.compose(o.p, _q, _s).toArray(mesh.instanceMatrix.array, n * 16);
      const col = mesh.instanceColor.array;
      col[n * 3] = o.c[0]; col[n * 3 + 1] = o.c[1]; col[n * 3 + 2] = o.c[2];
      n++;
    }
    mesh.count = n;
    if (!n) return;
    for (const a of [mesh.instanceMatrix, mesh.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  function landSolid(o) {
    if (o.stone) { onStone?.(o.p); o.stone = false; }
    if (o.v.y < -1.6) { o.v.y *= -0.22; o.v.x *= 0.45; o.v.z *= 0.45; o.w.multiplyScalar(0.5); }
    else { o.still = true; o.r.x = 0; o.r.z = 0; }
    return false;
  }
  function landDrop(o) {
    if (o.s.x > 0.014) stain(o.p.x, o.p.z, o.s.x * rand(6, 13));
    return true;
  }

  function update(dt) {
    for (let i=delayed.length-1; i>=0; i--) {
      if ((delayed[i].wait -= dt) <= 0) { eject(delayed[i]); delayed.splice(i,1); }
    }
    stepFires(dt);
    stepRockets(dt);
    stepBodies(bits, bitMesh, dt, landSolid);
    stepBodies(casings, caseMesh, dt, landSolid);
    stepBodies(drops, dropMesh, dt, landDrop);

    puffQ.begin();
    for (const o of puffs.items) {
      if (!o.on) continue;
      o.age += dt;
      const t = o.age / o.life;
      if (t >= 1) { o.on = false; continue; }
      const k = Math.exp(-o.drag * dt);
      o.v.x = wind + (o.v.x - wind) * k; o.v.z *= k;
      o.v.y = o.rise + (o.v.y - o.rise) * k - o.fall * dt;
      o.p.addScaledVector(o.v, dt);
      o.rot += o.spin * dt;
      const size = o.s0 + (o.s1 - o.s0) * (1 - (1 - t) ** 2.4), a = o.a * Math.min(1, o.age * 30) * (1 - t) ** 1.3;
      puffQ.push(o.p.x, o.p.y, o.p.z, o.seed, size, size * o.stretch, o.rot, t, o.c[0], o.c[1], o.c[2], a, 0, 0, 0, o.floor);
    }
    puffQ.end();

    glowQ.begin();
    for (const o of glows.items) {
      if (!o.on) continue;
      const t = o.age / o.life;
      // İlk kare her zaman çizilir: 33 ms'lik adımda bile namlu alevi görünür.
      if (t >= 1) { o.on = false; continue; }
      let w = o.w, h = o.h;
      if (o.type === 0 && o.g) { o.v.y -= o.g * dt; const s = o.v.length(); o.d.copy(o.v).divideScalar(s || 1); w = 0.03 + s * 0.022; }
      else if (o.type === 2) { const g = 0.6 + 0.6 * Math.sqrt(t); w *= g; h *= g; }
      const f = o.type === 1 ? w * 0.5 : 0; // alev namludan başlar
      const a = o.gain * (o.type === 0 && !o.g ? 1 : 1 - t * t);
      glowQ.push(o.p.x + o.d.x * f, o.p.y + o.d.y * f, o.p.z + o.d.z * f, o.seed, w, h, t, o.type, o.c[0], o.c[1], o.c[2], a, o.d.x, o.d.y, o.d.z, o.near);
      o.age += dt;
      o.p.addScaledVector(o.v, dt);
    }
    glowQ.end();

    if (!decalsDirty) return;
    decalsDirty = false;
    decalQ.begin();
    for (const o of decals.items) if (o.on) decalQ.push(o.p.x, o.p.y, o.p.z, o.seed, o.w, o.h, o.rot, o.type, o.c[0], o.c[1], o.c[2], o.a, o.slopeX, 0, o.slopeZ, 0);
    decalQ.end();
  }

  function clear() {
    delayed.length = 0;
    for (const pool of [puffs, glows, bits, casings, drops, decals, fires, rockets]) pool.clear();
    decalsDirty = true;
    update(0);
  }

  function vapor(pos) {
    const o = puff(pos,[.59,.66,.7],.085,.58,1.25,.46);
    o.v.set(.05,.19,-.52); o.drag=1.15; o.rise=.18;
  }
  function dust(pos) {
    const o = puff(pos,[.31,.24,.16],1.3,6,5,.21);
    o.v.set(1.6,.12,0); o.drag=.25; o.stretch=.54;
  }
  return { vapor, dust, gust(k) { wind = WIND + k*3; }, muzzle, casing, tracer, impact, chunk, blood, drip, explosion, smoke, burn, rocket, update, clear };
}
