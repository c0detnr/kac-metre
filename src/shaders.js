// render.js ve world.js'in ortak gölgelendirici parçaları.
import * as THREE from 'three';

// Yangınlar z=-130 düzleminde; hem gökyüzü hem sis aynı fonksiyonu kullanır ki dikiş görünmesin.
const FIRE = /* glsl */`
float fireBlob(vec2 p, vec3 f) { // f: x, genişlik, güç
  float d = (p.x - f.x) / f.y;
  return f.z * exp(-d * d) * exp(-max(p.y + 2.0, 0.0) / (f.y * 0.6));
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
  varying vec3 vFogWorld;
  ${FIRE}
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
    float behind = max(0.0, -0.8 - vFogWorld.z), glow = smoothstep(2.0, 24.0, behind); // siperin içi yangın rengine boyanmaz
    vec2 q = vec2(vFogWorld.x * 0.16 + fogNear * 0.16 + vFogWorld.z * 0.21, vFogWorld.y * 0.55 - fogNear * 0.03);
    float drift = fogNoise(q) * 0.65 + fogNoise(q * 2.3 + 7.0) * 0.35;
    float low = exp(-max(vFogWorld.y, 0.0) * 0.32);
    behind += 2.4 * smoothstep(0.3, 1.1, behind) * low; // siper içindeki pus: çömelen asker duvardan ayrılsın
    float amount = 1.0 - exp(-behind * (0.022 + 0.085 * low * drift));
    amount = max(amount, 0.10 * drift * exp(-max(vFogWorld.y, 0.0) * 2.5) * step(vFogWorld.z, 2.0));
    vec3 tint = fogColor + FIRE_COLOR * glow * fogFar * fireGlow(cameraPosition, normalize(vFogWorld - cameraPosition));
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
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise;\nuniform float uTime;');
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
      vec3 mudN = normalize(cross(dFdx(vFogWorld), dFdy(vFogWorld)));
      float flatness = smoothstep(0.90, 0.985, abs(mudN.y));
      float puddle = smoothstep(0.555, 0.585, mudA.a * 0.6 + (1.0 - mudB.r) * 0.4) * flatness * step(-40.0, vFogWorld.z);
      float wetness = smoothstep(0.35, 0.65, mudB.a * 0.6 + mudA.r * 0.4);
      diffuseColor.rgb = mix(vec3(0.078, 0.053, 0.031), vec3(0.030, 0.021, 0.013), wetness) * (0.2 + 1.6 * mudC.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.013, 0.012), puddle);
      diffuseColor.rgb *= mix(0.4, 1.0, smoothstep(0.25, 0.75, abs(mudN.y)));`,
    roughnessmap_fragment: 'roughnessFactor = mix(clamp(mix(0.95, 0.5, wetness) - smoothstep(0.52, 0.72, mudC.a) * 0.35, 0.3, 1.0), 0.27, puddle);',
    // Sıyırma açısında çamur bembeyaz parlamasın (kar gibi duruyordu); parlaklık suda ve ıslak lekelerde kalsın.
    lights_physical_fragment: 'material.specularF90 = mix(0.12 + 0.28 * wetness, 1.0, puddle);',
    // Fişek ve ay alçaktan gelir: yansıma tavana vurmasın, parlak kalan yalnızca su olsun.
    lights_fragment_end: /* glsl */`
      { vec3 s = reflectedLight.directSpecular * mix(0.3, 0.8, puddle);
        reflectedLight.directSpecular = s / (1.0 + mix(9.0, 2.5, puddle) * max(s.r, max(s.g, s.b))); }`,
    normal_fragment_maps: /* glsl */`
      vec2 slope = (mudA.gb - 0.5) * 0.35 + (mudB.bg - 0.5) * 0.9 + (mudC.gb - 0.5) * 1.5 + (texture2D(uNoise, mudP * 2.9).gb - 0.5) * 1.1;
      slope = mix(slope, rainRings(mudP) * 0.22 + (mudC.gb - 0.5) * vec2(0.05, 0.16), puddle);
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
    roughnessmap_fragment: 'roughnessFactor = clamp(roughnessFactor - 0.38 * smoothstep(0.4, 0.62, grimeB.r), 0.34, 1.0);',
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
    uniform vec3 uHorizon;
    uniform vec4 uBlast; // x, y, yarıçap, güç
    varying vec3 vDir;
    ${FIRE}
    void main() {
      vec3 d = normalize(vDir);
      float up = max(d.y, 0.0);
      vec2 uv = d.xz / (up + 0.16) * 0.13 + vec2(cameraPosition.x * 0.0006, 0.0);
      float big = texture2D(uNoise, uv + uTime * vec2(0.0016, 0.0005)).r;
      float small = texture2D(uNoise, uv * 2.7 + uTime * vec2(0.0034, 0.0) + big * 0.12).a;
      float cloud = smoothstep(0.36, 0.62, big * 0.62 + small * 0.38);
      vec3 moonDir = normalize(vec3(-0.42, 0.40, -0.82));
      float moon = pow(max(dot(d, moonDir), 0.0), 26.0);
      vec3 sky = mix(vec3(0.005, 0.008, 0.0105), vec3(0.062, 0.078, 0.081), cloud);
      sky += vec3(0.075, 0.095, 0.105) * moon * (1.15 - cloud);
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
      sky += max(uHorizon - vec3(0.040, 0.050, 0.052), 0.0) * 1.2; // fişek bulutu da aydınlatır
      vec2 b = (p - uBlast.xy) / uBlast.z;
      sky += vec3(0.75, 0.50, 0.30) * uBlast.w * exp(-dot(b, b)) * (0.5 + cloud);
      vec3 horizon = uHorizon + FIRE_COLOR * fire;
      gl_FragColor = vec4(mix(sky, horizon, exp(-up * 22.0)), 1.0);
    }`,
};

export const LIGHTS = 4;

export const rainShader = {
  vertexShader: /* glsl */`
    attribute vec4 aSeed;
    uniform float uTime;
    uniform vec3 uCenter, uSize, uLightPos[${LIGHTS}], uLightColor[${LIGHTS}], uFlarePos, uFlareColor;
    varying vec3 vColor;
    varying float vAlong;
    void main() {
      float speed = 11.0 + aSeed.w * 4.0;
      vec3 vel = vec3(-1.7, -speed, 0.0);
      vec3 p = aSeed.xyz * uSize + vel * uTime;
      p.xy = mod(p.xy - uCenter.xy, uSize.xy) + uCenter.xy - uSize.xy * 0.5;
      // Yürüme şeridi (-2.2..1.6) boş: sığınakların içine yağmasın.
      p.z = aSeed.z < 0.6 ? mix(-13.0, -2.2, aSeed.z / 0.6) : mix(1.6, 7.0, (aSeed.z - 0.6) / 0.4);
      vec3 light = vec3(0.030, 0.037, 0.040);
      for (int i = 0; i < ${LIGHTS}; i++) { vec3 d = uLightPos[i] - p; light += uLightColor[i] * 0.010 / (0.6 + dot(d, d)); }
      vec3 fd = uFlarePos - p; light += uFlareColor * 0.55 / (1.0 + 0.012 * dot(fd, fd));
      vColor = light * (0.5 + aSeed.w);
      vAlong = position.y;
      vec3 dir = normalize(vel), side = normalize(cross(dir, cameraPosition - p));
      p += dir * position.y * (0.28 + 0.3 * aSeed.w) + side * position.x * 0.0075;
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

export const finalShader = {
  vertexShader: fullscreen,
  fragmentShader: /* glsl */`
    uniform sampler2D tScene, tBloom, tDepth, uNoise;
    uniform mat4 uInvViewProj;
    uniform vec3 uCam, uLightPos[${LIGHTS}], uLightColor[${LIGHTS}], uFlarePos, uFlareColor;
    uniform float uTime, uHurt, uFade, uAspect;
    varying vec2 vUv;

    // Işığın sis içindeki parıltısı: bakış ışını boyunca 1/r² integralinin kapalı çözümü.
    float airlight(vec3 light, vec3 dir, float len, float soft) {
      vec3 to = light - uCam;
      float b = dot(to, dir), h = sqrt(max(dot(to, to) - b * b, 0.0) + soft);
      return (atan((len - b) / h) + atan(b / h)) / h;
    }
    void main() {
      vec3 c = texture2D(tScene, vUv).rgb;
      vec4 wp = uInvViewProj * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0);
      vec3 ray = wp.xyz / wp.w - uCam;
      float len = length(ray);
      vec3 dir = ray / len;
      float mist = 0.55 + 0.9 * texture2D(uNoise, (uCam.xy + dir.xy * 14.0) * 0.045 + uTime * vec2(0.012, 0.004)).r;
      for (int i = 0; i < ${LIGHTS}; i++) if (uLightColor[i].r > 0.0) c += uLightColor[i] * 0.0015 * mist * airlight(uLightPos[i], dir, len, 0.12);
      if (uFlareColor.g > 0.0) c += uFlareColor * 0.075 * mist * airlight(uFlarePos, dir, len, 0.10);

      vec3 bloom = textureLod(tBloom, vUv, 0.0).rgb * 0.3;
      for (int i = 1; i < 5; i++) {
        vec2 o = exp2(float(i)) * 0.5 / vec2(textureSize(tBloom, 0));
        bloom += (textureLod(tBloom, vUv + o, float(i)).rgb + textureLod(tBloom, vUv - o, float(i)).rgb
          + textureLod(tBloom, vUv + vec2(o.x, -o.y), float(i)).rgb + textureLod(tBloom, vUv + vec2(-o.x, o.y), float(i)).rgb) * 0.06;
      }
      c += bloom * 0.35;

      vec2 v = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
      float edge = dot(v, v);
      c *= 1.0 - 0.75 * smoothstep(0.10, 0.75, edge);

      // Tepe sıkıştırma tonu korur: patlama limon sarısına değil turuncudan beyaza gider.
      c *= 1.95 / (1.0 + 0.14 * max(c.r, max(c.g, c.b)));
      c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
      c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
      float g = dot(c, vec3(0.3, 0.59, 0.11));
      float warm = clamp((c.r - c.b) * 2.0, 0.0, 1.0);
      c = mix(vec3(g), c, 0.72 + 0.28 * warm);
      c += vec3(-0.006, 0.006, 0.004) * (1.0 - g);

      if (uHurt > 0.0) {
        float beat = 0.85 + 0.15 * sin(uTime * 6.5);
        vec2 q = vUv * vec2(uAspect, 1.0);
        float n = texture2D(uNoise, q * 0.55).r * 0.65 + texture2D(uNoise, q * 1.9).a * 0.35;
        float blood = smoothstep(0.50, 0.66, length((vUv - 0.5) * vec2(1.0, 0.92)) + (n - 0.5) * 0.75 + (uHurt * beat - 1.0) * 0.28);
        c = mix(c, vec3(g) * vec3(1.02, 0.95, 0.92), uHurt * 0.75);
        c = mix(c, vec3(0.16, 0.012, 0.008) * (0.35 + 1.1 * n) + c * 0.12, blood * min(uHurt * 1.6, 1.0) * 0.92);
        c *= 1.0 - uHurt * 0.35 * smoothstep(0.05, 0.4, edge);
      }
      float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      c += grain * (0.050 - 0.030 * g);
      gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
    }`,
};
