// Atlayışın havası: delip geçilen bulut katı ve hızla akan damlalar.
import * as THREE from 'three';
import { noiseTexture } from './shaders.js';

const PUFFS = 44, REACH = 190, DROPS = 130, BOX = 9;
const wrap = (v, r) => v - 2 * r * Math.floor((v + r) / (2 * r));

export function createSky(scene) {
  const color = { value: new THREE.Color() }, fade = { value: 0 };
  const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv); geo.instanceCount = PUFFS;
  const at = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage), seed = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1);
  geo.setAttribute('aAt', at); geo.setAttribute('aSeed', seed);
  const home = Array.from({ length: PUFFS }, (_, i) => { seed.array[i] = Math.random() * 9; return [(Math.random() - .5) * 2 * REACH, (Math.random() - .5) * 26, (Math.random() - .5) * 2 * REACH, 46 + Math.random() * 46]; });
  const clouds = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uNoise: { value: noiseTexture }, uColor: color, uFade: fade },
    vertexShader: /* glsl */`attribute vec4 aAt; attribute float aSeed; varying vec2 vUv; varying float vSeed, vA;
      void main() {
        vUv = uv; vSeed = aSeed;
        vec4 p = viewMatrix * vec4(aAt.xyz, 1.0);
        float d = length(aAt.xyz - cameraPosition), a = aSeed * 2.0;
        vA = smoothstep(3.0, 26.0, d) * (1.0 - smoothstep(120.0, ${REACH}.0, d));
        p.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * aAt.w;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`uniform sampler2D uNoise; uniform vec3 uColor; uniform float uFade; varying vec2 vUv; varying float vSeed, vA;
      void main() {
        vec2 q = vUv - .5; float r = length(q) * 2.0;
        float n = texture2D(uNoise, vUv * .55 + vSeed).r * .65 + texture2D(uNoise, vUv * 1.4 - vSeed).a * .35;
        float a = smoothstep(1.0, .25, r + (n - .5) * .9) * vA * uFade * .8;
        if (a < .004) discard;
        gl_FragColor = vec4(uColor * (.5 + 1.0 * n + .3 * q.y), a);
      }`,
  }));
  clouds.frustumCulled = false; clouds.renderOrder = 4; clouds.visible = false;

  const drops = Array.from({ length: DROPS }, () => [Math.random(), Math.random(), Math.random()].map((v) => (v - .5) * 2 * BOX));
  const pos = new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3).setUsage(THREE.DynamicDrawUsage), lineGeo = new THREE.BufferGeometry().setAttribute('position', pos);
  const streaks = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false }));
  streaks.frustumCulled = false; streaks.visible = false; streaks.renderOrder = 5;
  scene.add(clouds, streaks);

  return {
    /** deck: bulut katının ortası (dünya y) · v: beden hızı · eye: kamera */
    update(eye, v, deck) {
      color.value.copy(scene.fog.color).multiplyScalar(1.25);
      fade.value = THREE.MathUtils.smoothstep(eye.y - deck, -95, -45); clouds.visible = fade.value > .01;
      if (clouds.visible) {
        const order = home.map(([x, y, z, s]) => [eye.x + wrap(x - eye.x, REACH), deck + y, eye.z + wrap(z - eye.z, REACH), s]);
        order.sort((a, b) => (b[0] - eye.x) ** 2 + (b[1] - eye.y) ** 2 + (b[2] - eye.z) ** 2 - (a[0] - eye.x) ** 2 - (a[1] - eye.y) ** 2 - (a[2] - eye.z) ** 2);
        order.forEach((o, i) => at.array.set(o, i * 4)); at.needsUpdate = true;
      }
      const speed = Math.hypot(v.x, v.y, v.z), k = .022; streaks.material.opacity = THREE.MathUtils.smoothstep(speed, 14, 44) * .55; streaks.visible = streaks.material.opacity > .01;
      if (!streaks.visible) return;
      streaks.material.color.copy(scene.fog.color).multiplyScalar(1.9);
      drops.forEach(([x, y, z], i) => {
        const a = eye.x + wrap(x - eye.x, BOX), b = eye.y + wrap(y - eye.y, BOX), c = eye.z + wrap(z - eye.z, BOX);
        pos.array.set([a, b, c, a + v.x * k, b + v.y * k, c + v.z * k], i * 6);
      });
      pos.needsUpdate = true;
    },
    hide() { clouds.visible = streaks.visible = false; },
    show() { clouds.visible = streaks.visible = true; },
  };
}
