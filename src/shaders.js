// render.js ve world.js'in ortak gölgelendirici parçaları.
import * as THREE from 'three';

// Vakit ve hava. Düz nesneler: three.js uniform klonlarken bunları kopyalamaz, bütün malzemeler aynı değeri okur.
export const mood = {
  uMoodFog: { value: { x: 0.012, y: 0.05, z: 22, w: 41 } }, // sabit yoğunluk, alçak yoğunluk, ufuk pusunun inceliği, fon pusunun başladığı uzaklık
  uFogAir: { value: { x: 0, y: 0 } }, // x: 1 iken kamera drondadır, sis kameradan uzaklıkla koyulaşır
  uSunDir: { value: { x: -0.42, y: 0.40, z: -0.82, w: 26 } }, // güneş ya da ay; w: hâlenin darlığı
  uSunGlow: { value: { x: 0, y: 0, z: 0 } },
  uWet: { value: { x: 1, y: 1 } }, // ıslaklık, yağmur halkası
};
const MOOD_FOG = { uMoodFog: mood.uMoodFog, uFogAir: mood.uFogAir, uSunDir: mood.uSunDir, uSunGlow: mood.uSunGlow };
Object.assign(THREE.UniformsLib.fog, MOOD_FOG);
for (const lib of Object.values(THREE.ShaderLib)) if (lib.uniforms.fogColor) Object.assign(lib.uniforms, MOOD_FOG);
const SUN = /* glsl */`
uniform vec4 uSunDir;
uniform vec3 uSunGlow;
vec3 sunGlow(vec3 dir) { return uSunGlow * pow(max(dot(dir, uSunDir.xyz), 0.0), uSunDir.w); }
`;

// Yangınlar z=-130 düzleminde; hem gökyüzü hem sis aynı fonksiyonu kullanır ki dikiş görünmesin.
const FIRE = /* glsl */`
uniform vec2 uFogAir;
float fireBlob(vec2 p, vec3 f) { // f: x, genişlik, güç
  float d = (p.x - f.x) / f.y;
  return f.z * exp(-d * d) * exp(-max(p.y + 2.0, 0.0) / (f.y * 0.6))
    * mix(1.0, exp(min(p.y + 2.0, 0.0) / (f.y * 0.5)), uFogAir.x); // dron aşağı bakınca parıltı ayağının altına uzamasın
}
float fireGlow(vec3 cam, vec3 dir) {
  if (dir.z > -0.05) return 0.0;
  vec2 p = (cam + dir * ((-130.0 - cam.z) / dir.z)).xy;
  return fireBlob(p, vec3(-34.0, 18.0, 0.4)) + fireBlob(p, vec3(40.0, 24.0, 0.62)) + fireBlob(p, vec3(47.0, 7.0, 1.1))
    + fireBlob(p, vec3(112.0, 14.0, 0.35)) + fireBlob(p, vec3(168.0, 26.0, 0.55)) + fireBlob(p, vec3(160.0, 7.0, 1.0));
}
const vec3 FIRE_COLOR = vec3(0.30, 0.105, 0.028);
`;

// Yükseklik sisi three'nin sis parçalarının yerine geçer: sahnedeki her malzeme (asker, siper, efekt) aynı sisi alır.
// scene.fog bir THREE.Fog'dur ama alanları başka anlam taşır: near = zaman, far = yangın titremesi.
THREE.ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying vec3 vFogWorld;
#endif
`;
THREE.ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogWorld = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
#endif
`;
THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  uniform vec4 uMoodFog;
  varying vec3 vFogWorld;
  ${FIRE}${SUN}
  float fogHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.0); }
  float fogNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fogHash(i), fogHash(i + vec2(1, 0)), f.x), mix(fogHash(i + vec2(0, 1)), fogHash(i + vec2(1, 1)), f.x), f.y);
  }
#endif
`;
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  {
    // Sis yürüme şeridinin arkasında başlar: öndeki silüet hep açık fona düşer.
    vec3 away = vFogWorld - cameraPosition;
    float air = uFogAir.x, behind = mix(max(0.0, -0.8 - vFogWorld.z), length(away), air), glow = smoothstep(2.0, 24.0, behind); // siperin içi yangın rengine boyanmaz
    vec2 q = vec2(vFogWorld.x * 0.16 + fogNear * 0.16 + vFogWorld.z * 0.21, vFogWorld.y * 0.55 - fogNear * 0.03);
    float drift = fogNoise(q) * 0.65 + fogNoise(q * 2.3 + 7.0) * 0.35;
    float y1 = max(vFogWorld.y, 0.0) * 0.32, low = exp(-y1);
    float edge = 0.0;
    if (air > 0.0) {
      // Drondan: ışın boyunca ortalama alçak pus. Haritanın bittiği yer (şeridin gerisi, iki uç, çok uzak zemin) tümüyle sise gömülür.
      edge = 0.34 * max(vFogWorld.z - 2.2 + 3.0 * drift, 0.0) + 0.4 * (max(-34.0 - vFogWorld.x, 0.0) + max(vFogWorld.x - 194.0, 0.0)) + 0.06 * max(behind - 55.0, 0.0) * low;
      float y0 = max(cameraPosition.y, 0.0) * 0.32, dy = y1 - y0;
      low = abs(dy) < 0.02 ? low : (exp(-y0) - exp(-y1)) / dy;
    }
    behind += (1.0 - air) * 2.4 * smoothstep(0.3, 1.1, behind) * low; // siper içindeki pus: çömelen asker duvardan ayrılsın
    // w'den sonra yerdeki pus koyulaşır: uzak düşman çamura değil açık fona düşer.
    float amount = 1.0 - exp(-(behind * uMoodFog.x + (behind + 2.5 * max(behind - uMoodFog.w, 0.0)) * uMoodFog.y * low * drift + edge));
    amount = max(amount, 0.10 * drift * exp(-max(vFogWorld.y, 0.0) * 2.5) * step(vFogWorld.z, 2.0));
    vec3 look = normalize(away);
    vec3 tint = fogColor + glow * (FIRE_COLOR * fogFar * fireGlow(cameraPosition, look) + 0.55 * sunGlow(look));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, tint, amount);
  }
#endif
`;

// Döşenebilir gürültü: R yükseklik, GB eğim (normal için), A ikinci gürültü.
function makeNoise(size = 256) {
  const lattice = (seed) => {
    const cells = new Map();
    return (x, y, period) => {
      const at = (i, j) => {
        const key = ((j % period) * period + (i % period)) * 16 + Math.log2(period);
        if (!cells.has(key)) { const s = Math.sin(key * 12.9898 + seed) * 43758.5453; cells.set(key, s - Math.floor(s)); }
        return cells.get(key);
      };
      const i = Math.floor(x), j = Math.floor(y), s = (f) => f * f * (3 - 2 * f), u = s(x - i), v = s(y - j);
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  };
  const fbm = (seed) => {
    const noise = lattice(seed), out = new Float32Array(size * size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      let sum = 0, amp = 0.5;
      for (let period = 4; period <= 64; period *= 2, amp *= 0.5) sum += amp * noise(i / size * period, j / size * period, period);
      out[j * size + i] = sum;
    }
    return out;
  };
  const a = fbm(1), b = fbm(77), data = new Uint8Array(size * size * 4), m = size - 1;
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i;
    data[k * 4] = byte(a[k]);
    data[k * 4 + 1] = byte(0.5 + (a[j * size + ((i + 1) & m)] - a[j * size + ((i - 1) & m)]) * 4);
    data[k * 4 + 2] = byte(0.5 + (a[((j + 1) & m) * size + i] - a[((j - 1) & m) * size + i]) * 4);
    data[k * 4 + 3] = byte(b[k]);
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
export const noiseTexture = makeNoise();

function inject(material, uniforms, edits) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uWet: mood.uWet });
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise;\nuniform float uTime;\nuniform vec2 uWet;');
    for (const [chunk, code] of Object.entries(edits)) shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
  };
  material.customProgramCacheKey = () => Object.values(edits).join('');
  return material;
}

/** Islak çamur: normal ve pürüzlülük gürültüden, çukurlarda yağmur halkalı su. */
export function mudMaterial(uTime) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff });
  return inject(material, { uNoise: { value: noiseTexture }, uTime }, {
    normal_pars_fragment: /* glsl */`
      vec2 rainRings(vec2 p) {
        vec2 grad = vec2(0.0);
        for (int k = 0; k < 2; k++) {
          vec2 q = p * (k == 0 ? 3.1 : 4.7) + float(k) * 11.3, cell = floor(q);
          vec3 h = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
          float age = fract(uTime * 1.3 + h.z);
          vec2 v = q - cell - 0.3 - h.xy * 0.4;
          float d = length(v), w = d - age * 0.32;
          grad += v / max(d, 0.01) * sin(w * 60.0) * exp(-w * w * 700.0) * (1.0 - age);
        }
        return grad;
      }`,
    color_fragment: /* glsl */`
      vec2 mudP = vec2(vFogWorld.x, vFogWorld.z - vFogWorld.y * 0.9);
      vec4 mudA = texture2D(uNoise, mudP * 0.055);
      vec4 mudB = texture2D(uNoise, mudP.yx * 0.23 + 0.37);
      vec4 mudC = texture2D(uNoise, mudP * 0.81 + mudA.rg * 0.15);
      // Havadan bakınca küçük desen karo gibi tekrar eder: uzaklaştıkça söner, yerini geniş lekeler alır
      float mudFar = uFogAir.x * smoothstep(5.0, 18.0, distance(cameraPosition, vFogWorld));
      mudC = mix(mudC, vec4(0.15 + 0.7 * texture2D(uNoise, mudP.yx * 0.017 + mudA.ba * 0.08).a, 0.5, 0.5, 0.5), 0.85 * mudFar);
      vec3 mudN = normalize(cross(dFdx(vFogWorld), dFdy(vFogWorld)));
      float flatness = smoothstep(0.90, 0.985, abs(mudN.y));
      float puddle = smoothstep(0.555, 0.585, mudA.a * 0.6 + (1.0 - mudB.r) * 0.4 - (1.0 - uWet.x) * 0.07) * flatness * step(-40.0, vFogWorld.z);
      float wetness = smoothstep(0.35, 0.65, mudB.a * 0.6 + mudA.r * 0.4) * uWet.x;
      diffuseColor.rgb = mix(vec3(0.078, 0.053, 0.031), vec3(0.030, 0.021, 0.013), wetness) * (0.2 + 1.6 * mudC.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.013, 0.012), puddle);
      diffuseColor.rgb *= mix(0.4, 1.0, smoothstep(0.25, 0.75, abs(mudN.y)));`,
    roughnessmap_fragment: 'roughnessFactor = mix(clamp(mix(0.95, 0.5, wetness) - smoothstep(0.52, 0.72, mudC.a) * 0.35, 0.3, 1.0), 0.27, puddle);',
    // Sıyırma açısında çamur bembeyaz parlamasın (kar gibi duruyordu); parlaklık suda ve ıslak lekelerde kalsın.
    lights_physical_fragment: 'material.specularF90 = mix(0.05 + 0.12 * wetness, 0.8, puddle);',
    // Fişek ve ay alçaktan gelir: yansıma tavana vurmasın, parlak kalan yalnızca su olsun.
    lights_fragment_end: /* glsl */`
      { vec3 s = reflectedLight.directSpecular * mix(0.12, 0.42, puddle);
        reflectedLight.directSpecular = s / (1.0 + mix(16.0, 5.0, puddle) * max(s.r, max(s.g, s.b))); }`,
    normal_fragment_maps: /* glsl */`
      vec2 slope = (mudA.gb - 0.5) * 0.35 + (mudB.bg - 0.5) * 0.9 + (mudC.gb - 0.5) * 1.5 + (texture2D(uNoise, mudP * 2.9).gb - 0.5) * 1.1;
      slope *= 1.0 - 0.75 * mudFar;
      slope = mix(slope, rainRings(mudP) * 0.22 * uWet.y + (mudC.gb - 0.5) * vec2(0.05, 0.16), puddle);
      normal = normalize(normal - (viewMatrix * vec4(slope.x, -0.25 * slope.y, slope.y, 0.0)).xyz * (1.0 - 0.6 * smoothstep(8.0, 40.0, -vFogWorld.z)));`,
  });
}

/** Dünya konumlu kir: tahta, çuval, sac gibi tekrar eden parçaları birbirinden ayırır; alt kısımlar çamurlu. */
export function grimy(material, uTime) {
  return inject(material, { uNoise: { value: noiseTexture }, uTime }, {
    color_fragment: /* glsl */`
      vec4 grimeA = texture2D(uNoise, vec2(vFogWorld.x + vFogWorld.z * 0.7, vFogWorld.y * 0.45) * 0.31);
      vec4 grimeB = texture2D(uNoise, vec2(vFogWorld.x * 1.4 + vFogWorld.z, vFogWorld.y * 0.22) * 1.1);
      float grime = smoothstep(0.32, 0.68, grimeA.r * 0.6 + grimeB.a * 0.4);
      float splash = (1.0 - smoothstep(0.0, 0.55, vFogWorld.y - 0.5 * grimeA.a)) * step(-3.0, vFogWorld.z);
      diffuseColor.rgb *= mix(1.3, 0.5, grime);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.037, 0.028), splash * 0.75);`,
    // Ayın düz yüzeydeki yansıması dürbünde beyaz leke olmasın
    lights_fragment_end: 'reflectedLight.directSpecular /= 1.0 + 10.0 * max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b));',
    roughnessmap_fragment: 'roughnessFactor = clamp(roughnessFactor - 0.38 * uWet.x * smoothstep(0.4, 0.62, grimeB.r), 0.34, 1.0);',
  });
}

export const skyShader = {
  vertexShader: /* glsl */`
    varying vec3 vDir;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vDir = world.xyz - cameraPosition;
      gl_Position = projectionMatrix * viewMatrix * world;
      gl_Position.z = gl_Position.w * 0.99999;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D uNoise;
    uniform float uTime, uFlicker;
    uniform vec3 uHorizon, uGap, uCloud, uLift; // uLift: fişek ve şimşeğin buluta verdiği ışık
    uniform vec4 uMoodFog, uBlast; // x, y, yarıçap, güç
    varying vec3 vDir;
    ${FIRE}${SUN}
    void main() {
      vec3 d = normalize(vDir);
      float up = max(d.y, 0.0);
      vec2 uv = d.xz / (up + 0.16) * 0.13 + vec2(cameraPosition.x * 0.0006, 0.0);
      float big = texture2D(uNoise, uv + uTime * vec2(0.0016, 0.0005)).r;
      float small = texture2D(uNoise, uv * 2.7 + uTime * vec2(0.0034, 0.0) + big * 0.12).a;
      float cloud = smoothstep(0.36, 0.62, big * 0.62 + small * 0.38);
      vec3 glow = sunGlow(d);
      vec3 sky = mix(uGap, uCloud, cloud) + glow * (1.15 - 0.5 * cloud);
      float fire = fireGlow(cameraPosition, d) * uFlicker;
      // Bulutun altı yangını, duman sütunu ise karanlığı taşır.
      sky += FIRE_COLOR * fire * (0.55 + 0.9 * cloud);
      vec2 p = d.z < -0.05 ? (cameraPosition + d * ((-130.0 - cameraPosition.z) / d.z)).xy : vec2(1e4);
      for (int i = 0; i < 2; i++) {
        float x0 = i == 0 ? 47.0 : 160.0;
        float h = max(p.y, 0.0), width = 2.5 + h * 0.22;
        float n = texture2D(uNoise, vec2(p.x * 0.012, h * 0.010 - uTime * 0.006) + float(i) * 0.4).r;
        float c = (p.x - x0 - h * 0.45 - (n - 0.5) * 22.0) / width;
        sky *= 1.0 - 0.72 * exp(-c * c) * exp(-h * 0.012) * smoothstep(0.0, 8.0, h) * smoothstep(0.25, 0.6, n + 0.15);
      }
      sky += uLift * (0.5 + 1.2 * cloud);
      vec2 b = (p - uBlast.xy) / uBlast.z;
      sky += vec3(0.75, 0.50, 0.30) * uBlast.w * exp(-dot(b, b)) * (0.5 + cloud);
      vec3 horizon = uHorizon + FIRE_COLOR * fire + 0.55 * glow;
      gl_FragColor = vec4(mix(sky, horizon, exp(-up * uMoodFog.z)), 1.0);
    }`,
};

export const LIGHTS = 4;

export const rainShader = {
  vertexShader: /* glsl */`
    attribute vec4 aSeed;
    uniform float uTime, uWind, uZoom;
    uniform vec3 uCenter, uSize, uRainColor, uLightPos[${LIGHTS}], uLightColor[${LIGHTS}], uFlarePos, uFlareColor;
    varying vec3 vColor;
    varying float vAlong;
    void main() {
      vec3 vel = vec3(-uWind, -11.0 - aSeed.w * 4.0, uWind * 0.3);
      // Damla dünyada durur, kutu kamerayla gezer: kamera oynayınca yağmur sürüklenmez.
      vec3 p = mod(aSeed.xyz * uSize + vel * uTime - uCenter, uSize) + uCenter - uSize * 0.5;
      vec3 light = uRainColor;
      for (int i = 0; i < ${LIGHTS}; i++) { vec3 d = uLightPos[i] - p; light += uLightColor[i] * 0.008 / (0.8 + dot(d, d)); }
      vec3 fd = uFlarePos - p; light += uFlareColor * 0.14 / (1.0 + 0.012 * dot(fd, fd));
      float dist = distance(cameraPosition, p);
      // Yakın damla ekranda kalın dikine çizgi olur: 3 m'den yakını çizilmez.
      vColor = light * (0.25 + 0.6 * aSeed.w) * smoothstep(3.0, 6.5, dist / uZoom);
      vAlong = position.y;
      vec3 dir = normalize(vel), side = normalize(cross(dir, cameraPosition - p));
      p += dir * position.y * (0.22 + 0.25 * aSeed.w) + side * position.x * 0.0006 * dist / uZoom;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: /* glsl */`
    varying vec3 vColor;
    varying float vAlong;
    void main() { gl_FragColor = vec4(vColor * sin(vAlong * 3.1416), 1.0); }`,
};

const fullscreen = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Çeyrek boy parlak alan; mip zinciri bloom'un bulanıklığını verir. */
export const brightShader = {
  vertexShader: fullscreen,
  fragmentShader: /* glsl */`
    uniform sampler2D tScene;
    uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
      vec3 c = vec3(0.0);
      for (int i = 0; i < 4; i++) c += min(texture2D(tScene, vUv + uTexel * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb, vec3(24.0));
      c *= 0.25;
      gl_FragColor = vec4(c * smoothstep(0.35, 1.4, max(c.r, max(c.g, c.b))), 1.0);
    }`,
};

// Nişangâhlar. blur: tüpün dışı bulanır; tint: cam rengi ve yansıma; gain: camın aydınlattığı pay.
// Birim: ekranın kısa kenarı 1, orta (0,0), yukarı +y. Doku ±0.6'yı kaplar, ötesinde kenar satırı uzar.
export const OPTICS = {
  iron: { zoom: 1, blur: 0, tint: 0, gain: 1 },
  reddot: { zoom: 1, blur: 0, tint: 0.45, gain: 1 },
  holo: { zoom: 1, blur: 0, tint: 0.6, gain: 1 },
  x2: { zoom: 2, blur: 1, tint: 0.5, gain: 1.2 },
  x3: { zoom: 3, blur: 1, tint: 0.5, gain: 1.3 },
  aug: { zoom: 1.5, blur: 1, tint: 0.6, gain: 1.1 },
  sniper: { zoom: 4, blur: 1, tint: 0, gain: 1.4 },
};
const OPTIC_PX = 1024;
const opticTexture = (premultiplyAlpha) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = OPTIC_PX;
  const tex = new THREE.CanvasTexture(canvas);
  Object.assign(tex, { premultiplyAlpha, generateMipmaps: false, minFilter: THREE.LinearFilter });
  return tex;
};
export const opticBody = opticTexture(true); // gövde: renk + örtme
export const opticMark = opticTexture(false); // R koyu çizgi, G ışıklı işaret, B cam

/** İki dokuyu seçilen nişangâha göre yeniden çizer; shader değişmez, bu yüzden derleme takılması olmaz. */
export function drawOptic(name) {
  const TAU = Math.PI * 2;
  const open = (canvas) => {
    const g = canvas.getContext('2d'), n = canvas.width;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, n, n);
    g.setTransform(n / 1.2, 0, 0, -n / 1.2, n / 2, n / 2);
    return g;
  };
  const body = open(opticBody.image), mark = open(opticMark.image);
  const ring = (g, r, w, style, x = 0, y = 0) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = w; g.strokeStyle = style; g.stroke(); };
  const disc = (g, r, style, x = 0, y = 0) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = style; g.fill(); };
  const poly = (g, style, ...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fillStyle = style; g.fill(); };
  const line = (g, w, style, ...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]); g.lineWidth = w; g.strokeStyle = style; g.stroke(); };
  const fade = (g, r0, r1, a, b) => { const f = g.createRadialGradient(0, 0, r0, 0, 0, r1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
  // Göze yakın parçalar: küçük tuvale çizip büyütmek her tarayıcıda çalışan bulanıklıktır
  const blurred = (n, draw) => {
    const small = document.createElement('canvas');
    small.width = small.height = n;
    draw(open(small));
    body.save(); body.setTransform(1, 0, 0, 1, 0, 0);
    body.imageSmoothingQuality = 'high';
    body.drawImage(small, 0, 0, OPTIC_PX, OPTIC_PX);
    body.restore();
  };
  // Silahın üst hattı: ekranın altına doğru genişler
  const receiver = (top, half, base = '#1d1f1e', edge = '#3a3d3b') => blurred(72, (g) => {
    poly(g, base, -half, top, half, top, half * 2.3, -0.62, -half * 2.3, -0.62);
    poly(g, edge, -half * 0.55, top, half * 0.55, top, half * 0.9, -0.62, -half * 0.9, -0.62);
    for (let i = 0; i < 4; i++) { const y = top - 0.03 - i * i * 0.018 - i * 0.03; line(g, 0.012 + i * 0.005, base, -half * 1.6, y, half * 1.6, y); }
  });
  // İnce uzun işaretler açık zeminde koyu, karanlıkta belli belirsiz kırmızı
  const etch = (w, ...p) => { line(mark, w, '#f00', ...p); line(mark, w, 'rgba(255,90,0,1)', ...p); };

  mark.save(); mark.setTransform(1, 0, 0, 1, 0, 0); mark.fillStyle = '#000'; mark.fillRect(0, 0, OPTIC_PX, OPTIC_PX); mark.restore();
  mark.globalCompositeOperation = 'lighter'; // kanallar birbirini silmesin
  const glassDisc = (r0, r1) => { mark.fillStyle = fade(mark, r0, r1, '#00f', '#000'); mark.fillRect(-0.6, -0.6, 1.2, 1.2); };
  const dot = (r) => { disc(mark, r * 3, fade(mark, r * 0.8, r * 3, 'rgba(0,255,0,0.28)', 'rgba(0,255,0,0)')); disc(mark, r, '#0f0'); };
  // Tüpün içi: kenara doğru kararır
  const tube = (r, dark = 0.9) => { body.fillStyle = fade(body, r * 0.76, r, 'rgba(0,0,0,0)', `rgba(0,0,0,${dark})`); body.beginPath(); body.arc(0, 0, r + 0.004, 0, TAU); body.fill(); };
  const outside = (r, style) => { body.beginPath(); body.rect(-0.7, -0.7, 1.4, 1.4); body.arc(0, 0, r, 0, TAU, true); body.fillStyle = style; body.fill('evenodd'); };

  if (name === 'iron') {
    mark.fillStyle = '#00f'; mark.fillRect(-0.6, -0.6, 1.2, 1.2);
    poly(mark, '#f00', -0.0065, 0, 0.0065, 0, 0.011, -0.3, -0.011, -0.3); // arpacık: ucu nişan noktası
    ring(mark, 0.062, 0.008, '#c00', 0, -0.012);
    disc(mark, 0.0042, 'rgba(0,255,0,0.75)', 0, -0.0055);
    receiver(-0.2, 0.09);
    blurred(150, (g) => {
      ring(g, 0.128, 0.04, '#191b1a'); ring(g, 0.142, 0.008, '#41443f');
      poly(g, '#191b1a', -0.05, -0.13, 0.05, -0.13, 0.08, -0.27, -0.08, -0.27);
      for (const s of [-1, 1]) poly(g, '#212422', s * 0.185, 0.0, s * 0.215, 0.0, s * 0.2, -0.27, s * 0.09, -0.27, s * 0.165, -0.17);
    });
  } else if (name === 'reddot') {
    disc(mark, 0.182, '#00f');
    dot(0.0062);
    receiver(-0.27, 0.12);
    poly(body, '#171918', -0.085, -0.17, 0.085, -0.17, 0.11, -0.3, -0.11, -0.3);
    poly(body, '#232624', 0.175, -0.05, 0.215, -0.045, 0.215, 0.045, 0.175, 0.05); // parlaklık düğmesi
    ring(body, 0.187, 0.02, '#161817'); ring(body, 0.195, 0.003, '#565b57'); ring(body, 0.178, 0.002, '#343836');
  } else if (name === 'holo') {
    const window_ = [-0.225, -0.15, 0.225, -0.15, 0.225, 0.135, 0.19, 0.17, -0.19, 0.17, -0.225, 0.135];
    poly(mark, '#00f', ...window_);
    ring(mark, 0.064, 0.0042, '#0f0');
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); line(mark, 0.0042, '#0f0', c * 0.064, s * 0.064, c * 0.08, s * 0.08); }
    dot(0.0042);
    receiver(-0.3, 0.15);
    poly(body, '#191b1a', -0.27, -0.14, 0.27, -0.14, 0.255, -0.33, -0.255, -0.33);
    poly(body, '#2b2e2c', -0.255, -0.16, 0.255, -0.16, 0.25, -0.175, -0.25, -0.175);
    for (const x of [-0.05, 0.05]) poly(body, '#2f3330', x - 0.03, -0.22, x + 0.03, -0.22, x + 0.03, -0.265, x - 0.03, -0.265);
    body.lineJoin = 'miter';
    const frame = [...window_, -0.225, -0.15, 0.225, -0.15];
    line(body, 0.036, '#151716', ...frame);
    line(body, 0.003, '#5a5f5b', -0.243, -0.14, -0.243, 0.142, -0.197, 0.188, 0.197, 0.188, 0.243, 0.142, 0.243, -0.14);
  } else if (name === 'x2') {
    glassDisc(0.27, 0.37);
    for (const [c, s] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) etch(0.0028, c * 0.022, s * 0.022, c * 0.37, s * 0.37);
    dot(0.0055);
    outside(0.49, 'rgba(8,9,9,0.62)');
    receiver(-0.42, 0.2);
    tube(0.37);
    ring(body, 0.43, 0.124, '#101211'); ring(body, 0.375, 0.008, '#050505'); ring(body, 0.44, 0.02, '#1d201e'); ring(body, 0.487, 0.004, '#4b504c');
  } else if (name === 'x3') {
    glassDisc(0.25, 0.35);
    line(mark, 0.0065, '#0f0', -0.03, -0.036, 0, 0, 0.03, -0.036); // ok ucu: tepesi nişan noktası
    etch(0.0026, 0, -0.045, 0, -0.17);
    [[0.062, 0.036], [0.095, 0.027], [0.125, 0.02], [0.152, 0.014]].forEach(([y, w]) => etch(0.003, -w, -y, w, -y));
    for (const s of [-1, 1]) etch(0.0028, s * 0.1, 0, s * 0.35, 0);
    outside(0.352, '#060707');
    // Prizma gövdesi: köşeleri kesik kutu, üstte ve sağda ayar kuleleri
    const a = 0.47, b = 0.29;
    body.beginPath();
    for (const [x, y] of [[a, b], [b, a], [-b, a], [-a, b], [-a, -b], [-b, -a], [b, -a], [a, -b]]) body.lineTo(x, y);
    body.closePath(); body.moveTo(0.352, 0); body.arc(0, 0, 0.352, 0, TAU);
    body.fillStyle = '#1a1c1b'; body.fill('evenodd');
    line(body, 0.005, '#4a4f4b', -a, -b, -a, b, -b, a, b, a, a, b, a, -b);
    for (const x of [-0.36, 0.36]) for (const y of [-0.3, 0.3]) { disc(body, 0.018, '#0b0c0c', x, y); line(body, 0.004, '#3b3f3c', x - 0.011, y - 0.008, x + 0.011, y + 0.008); }
    tube(0.352); ring(body, 0.36, 0.014, '#0a0b0b'); ring(body, 0.369, 0.003, '#3a3e3b');
  } else if (name === 'aug') {
    glassDisc(0.32, 0.41);
    for (const [c, s] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) etch(0.0024, c * 0.036, s * 0.036, c * 0.41, s * 0.41);
    ring(mark, 0.036, 0.0034, '#f00'); ring(mark, 0.036, 0.0034, 'rgba(0,255,0,0.45)');
    outside(0.44, 'rgba(8,9,8,0.42)');
    receiver(-0.4, 0.17, '#2c3024', '#474c39');
    tube(0.41, 0.75);
    ring(body, 0.424, 0.03, '#24281f'); ring(body, 0.436, 0.004, '#666c54'); ring(body, 0.411, 0.004, '#0a0b09');
  } else {
    glassDisc(0.3, 0.46);
    for (const [c, s] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      line(mark, 0.0026, '#f00', 0, 0, c * 0.46, s * 0.46);
      line(mark, 0.0055, '#f00', c * 0.24, s * 0.24, c * 0.46, s * 0.46);
      line(mark, 0.0026, 'rgba(0,255,0,0.45)', 0, 0, c * 0.03, s * 0.03);
    }
    outside(0.459, '#000');
    tube(0.46, 1);
  }
  opticBody.needsUpdate = opticMark.needsUpdate = true;
}

export const finalShader = {
  vertexShader: fullscreen,
  fragmentShader: /* glsl */`
    uniform sampler2D tScene, tBloom, tDepth, uNoise, tBody, tMark;
    uniform vec2 uMark, uBodyAt; // nişan işaretinin ve gövdenin ekrandaki yeri
    uniform vec3 uOptic; // bulanıklık, cam, parlaklık
    uniform float uBodyLight;
    uniform vec3 uFeed; // analog yayın: açık mı, bozulma, mercek bükülmesi
    uniform mat4 uInvViewProj;
    uniform vec3 uCam, uLightPos[${LIGHTS}], uLightColor[${LIGHTS}], uFlarePos, uFlareColor;
    uniform float uTime, uHurt, uSuppress, uScope, uFade, uAspect;
    varying vec2 vUv;

    // Işığın sis içindeki parıltısı: bakış ışını boyunca 1/r² integralinin kapalı çözümü.
    float airlight(vec3 light, vec3 dir, float len, float soft) {
      vec3 to = light - uCam;
      float b = dot(to, dir), h = sqrt(max(dot(to, to) - b * b, 0.0) + soft);
      return (atan((len - b) / h) + atan(b / h)) / h;
    }
    float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.0); }
    void main() {
      vec2 uv = vUv;
      float tick = floor(mod(uTime, 60.0) * 24.0), row = floor(vUv.y * 240.0);
      if (uFeed.x > 0.0) {
        vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0) / max(uAspect, 1.0);
        float n = uFeed.y, k = uFeed.z, band = hash(vec2(floor(vUv.y * 13.0 + tick * 0.37), tick));
        uv = 0.5 + (vUv - 0.5) * (1.0 + k * dot(q, q)) / (1.0 + k * 0.25 * (1.0 + pow(min(uAspect, 1.0 / uAspect), 2.0))); // köşe köşede kalır
        uv.x += step(1.0 - 0.55 * n, band) * (hash(vec2(band * 91.0, tick)) - 0.5) * 0.22 * n + (hash(vec2(row, tick)) - 0.5) * 0.03 * n * n;
        uv = clamp(uv, 0.001, 0.999);
      }
      vec3 c = texture2D(tScene, uv).rgb;
      if (uFeed.x > 0.0) {
        float split = 0.0009 + 0.008 * uFeed.y;
        c.r = texture2D(tScene, uv + vec2(split, 0.0)).r;
        c.b = texture2D(tScene, uv - vec2(split, 0.0)).b;
      }
      float squeeze = 0.0; // bastırılma: görüş kenardan daralır, daralan yer bulanır
      vec2 lens = (vUv - 0.5) * vec2(uAspect, 1.0) / min(uAspect, 1.0); // dürbün dairesi kısa kenara oturur
      vec2 bodyUv = (lens - uBodyAt) / 1.2 + 0.5;
      float glass = uScope > 0.0 ? texture2D(tMark, bodyUv).b : 0.0;
      if (uSuppress + uScope * uOptic.x > 0.0) {
        squeeze = uSuppress * smoothstep(0.34 - 0.24 * uSuppress, 0.68 - 0.12 * uSuppress, length((vUv - 0.5) * vec2(mix(1.0, uAspect, 0.5), 1.0)));
        float soft = max(squeeze, uScope * uOptic.x * 1.2 * (1.0 - glass));
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 2.4;
          c += min(texture2D(tScene, vUv + vec2(cos(a) / uAspect, sin(a)) * (0.004 + 0.0014 * float(i)) * soft).rgb, vec3(8.0));
        }
        c /= 9.0;
      }
      vec4 wp = uInvViewProj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
      vec3 ray = wp.xyz / wp.w - uCam;
      float len = length(ray);
      vec3 dir = ray / len;
      float mist = 0.55 + 0.9 * texture2D(uNoise, (uCam.xy + dir.xy * 14.0) * 0.045 + uTime * vec2(0.012, 0.004)).r;
      for (int i = 0; i < ${LIGHTS}; i++) if (uLightColor[i].r > 0.0) c += uLightColor[i] * 0.0015 * mist * airlight(uLightPos[i], dir, len, 0.12);
      if (uFlareColor.g > 0.0) c += uFlareColor * 0.075 * mist * airlight(uFlarePos, dir, len, 0.10);

      vec3 bloom = textureLod(tBloom, uv, 0.0).rgb * 0.3;
      for (int i = 1; i < 5; i++) {
        vec2 o = exp2(float(i)) * 0.5 / vec2(textureSize(tBloom, 0));
        bloom += (textureLod(tBloom, uv + o, float(i)).rgb + textureLod(tBloom, uv - o, float(i)).rgb
          + textureLod(tBloom, uv + vec2(o.x, -o.y), float(i)).rgb + textureLod(tBloom, uv + vec2(-o.x, o.y), float(i)).rgb) * 0.06;
      }
      c += bloom * 0.35;

      vec2 v = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
      float edge = dot(v, v);
      c *= (1.0 - 0.75 * smoothstep(0.10, 0.75, edge)) * (1.0 - 0.88 * squeeze) * mix(1.0, uOptic.z, uScope);

      // Tepe sıkıştırma tonu korur: patlama limon sarısına değil turuncudan beyaza gider.
      c *= 1.95 / (1.0 + 0.14 * max(c.r, max(c.g, c.b)));
      c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
      c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
      float g = dot(c, vec3(0.3, 0.59, 0.11));
      float warm = clamp((c.r - c.b) * 2.0, 0.0, 1.0);
      c = mix(vec3(g), c, 0.72 + 0.28 * warm);
      c += vec3(-0.006, 0.006, 0.004) * (1.0 - g);

      if (uHurt * (1.0 - uFeed.z) > 0.0) { // kan gözlüğe değil göze bulaşır
        float beat = 0.85 + 0.15 * sin(uTime * 6.5);
        vec2 q = vUv * vec2(uAspect, 1.0);
        float n = texture2D(uNoise, q * 0.55).r * 0.65 + texture2D(uNoise, q * 1.9).a * 0.35;
        float blood = smoothstep(0.50, 0.66, length((vUv - 0.5) * vec2(1.0, 0.92)) + (n - 0.5) * 0.75 + (uHurt * beat - 1.0) * 0.28);
        c = mix(c, vec3(g) * vec3(1.02, 0.95, 0.92), uHurt * 0.75);
        c = mix(c, vec3(0.16, 0.012, 0.008) * (0.35 + 1.1 * n) + c * 0.12, blood * min(uHurt * 1.6, 1.0) * 0.92);
        c *= 1.0 - uHurt * 0.35 * smoothstep(0.05, 0.4, edge);
      }
      float veil = 1.0; // gövdenin açık bıraktığı pay
      if (uScope > 0.0) {
        float shine = smoothstep(0.10, 0.0, abs(bodyUv.x + bodyUv.y * 0.6 - 0.93)) + 0.6 * smoothstep(0.03, 0.0, abs(bodyUv.x + bodyUv.y * 0.6 - 0.80));
        c = mix(c, c * vec3(0.90, 0.97, 1.0) + vec3(0.040, 0.050, 0.058) * shine * uBodyLight, glass * uOptic.y);
        vec2 line = texture2D(tMark, (lens - uMark) / 1.2 + 0.5).rg * smoothstep(0.0, 0.08, glass);
        c = mix(c, vec3(0.030, 0.032, 0.031) * uBodyLight, line.r * 0.94);
        c = mix(c, mix(vec3(0.95, 0.10, 0.06), vec3(1.0, 0.45, 0.36), smoothstep(0.8, 1.0, line.g)), min(line.g, 1.0));
        vec4 housing = texture2D(tBody, bodyUv);
        c = c * (1.0 - housing.a) + housing.rgb * uBodyLight;
        veil = 1.0 - 0.8 * housing.a;
      }
      float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      c += grain * (0.050 - 0.030 * g) * veil;
      if (uFeed.x > 0.0) {
        float n = uFeed.y, snow = hash(vec2(floor(vUv.x * uAspect * 200.0) + tick * 7.0, row + tick * 13.0));
        c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.86 - 0.6 * n) * vec3(1.02, 1.0, 0.97) + 0.012;
        c = mix(c, vec3(0.62 * snow), clamp(n * n * n * n * 0.9 + n * 0.05, 0.0, 0.95));
        c += 0.5 * step(1.0 - 0.05 * n, hash(vec2(floor(vUv.x * 40.0 + snow), row + tick * 3.0))) * n;
        c *= 0.93 + 0.07 * cos(gl_FragCoord.y * 2.0944); // 3 piksellik tarama çizgisi: her ekranda ince, hare yapmaz
      }
      gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
    }`,
};
