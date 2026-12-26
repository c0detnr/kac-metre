import { createPace } from './pace.js';
import * as THREE from 'three';
import { createOptic } from './optic.js';
import { OPTICS } from './rules.js';
import { LIGHTS, RING, brightShader, finalShader, mood, noiseTexture, rainShader, skyShader } from './shaders.js';

const FLARE_TINT = new THREE.Color(1.0, 0.86, 0.66);
const BOLT_TINT = new THREE.Color(0.80, 0.90, 1.0);
const FLARE_TIME = 12;
const FIRES = [-34, 47, 160]; // shaders.js'teki büyük yangınların x'i
const SHADOW = 17; // gölge haritasının yarı genişliği (m); dron yükseldikçe büyür

// Askere göre kamera: sağa, yukarı, geriye (m), dikey görüş açısı, en az yatay görüş açısı (dik ekran), yatış
const VIEWS = {
  cover: [0.35, 2.0, 4.0, 45, 40, 0],
  aim: [0.57, 1.68, 1.95, 29, 32, 0],
  scope: [0.12, 1.56, 0.12, 27, 30, 0],
  run: [0.25, 2.2, 5.0, 50, 46, 0],
  dead: [0.45, 0.5, 2.7, 45, 40, 0.24],
  walk: [0.48, 1.85, 3.1, 47, 43, 0],
  high: [0.62, 1.8, 3.3, 45, 41, 0],
  tank: [0, 4.1, 11.4, 50, 46, 0],
};
const PEEK_FOV = 42;
const GAP = 0.4, SKIN = 0.25; // kameranın duvarla arasında istenen ve asla aşılmayan pay (m)

// fog/gap/cloud: ufuk, bulut aralığı, bulut. sun: yön + hâlenin darlığı. density: asker boyunda metre başına sis.
const TIMES = {
  morning: { fog: [0.077, 0.109, 0.147], gap: [0.045, 0.071, 0.11], cloud: [0.106, 0.143, 0.18], sun: [0.40, 0.30, -0.87, 5], glow: [0.050, 0.048, 0.040], key: 0xbfdaf7, power: 1.0, hemi: 3.0, density: 0.028, haze: 9, fire: 0.25, lamp: 0 },
  noon: { fog: [0.104, 0.110, 0.110], gap: [0.078, 0.084, 0.086], cloud: [0.128, 0.134, 0.134], sun: [-0.35, 0.80, -0.50, 3], glow: [0.020, 0.020, 0.019], key: 0xdde2e0, power: 1.3, hemi: 3.6, density: 0.017, haze: 16, fire: 0.15, lamp: 0 },
  evening: { fog: [0.062, 0.057, 0.051], gap: [0.026, 0.029, 0.032], cloud: [0.076, 0.069, 0.061], sun: [0.24, 0.17, -0.96, 34], glow: [0.56, 0.206, 0.073], key: 0xf0c098, power: 5, hemi: 1.4, density: 0.019, haze: 12, fire: 0.5, lamp: 0.7 },
  night: { fog: [0.040, 0.050, 0.052], gap: [0.005, 0.008, 0.0105], cloud: [0.062, 0.078, 0.081], sun: [-0.42, 0.40, -0.82, 26], glow: [0.075, 0.095, 0.105], key: 0xccdff5, power: 1.7, hemi: 1.5, density: 0.020, haze: 22, fire: 1, lamp: 1 },
};
// light: bulutun geçirdiği ışık, sun: güneş/ay ve hâlesi
const WEATHERS = {
  dry: { light: 1, sun: 1, density: 1, wet: 0.45, rain: 0, wind: 0 },
  rain: { light: 0.88, sun: 0.6, density: 1.15, wet: 0.85, rain: 1700, wind: 1.7 },
  storm: { light: 0.72, sun: 0.35, density: 1.35, wet: 1, rain: 4200, wind: 4.2 },
  gale: { light: 0.66, sun: 0.29, density: 1.35, wet: .93, rain: 2200, wind: 10 },
  winter: { light: .96, sun: .62, density: 1.24, wet: .34, rain: 0, wind: 1.8 },
  fog: { light: 0.95, sun: 0.35, density: 1, wet: 0.6, rain: 0, wind: 0 },
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const { clamp, damp, smoothstep, DEG2RAD } = THREE.MathUtils;

const v = new THREE.Vector3();
const basePos = new THREE.Vector3();
const baseQuat = new THREE.Quaternion();
/** torch: fener ışığı olsun mu. Sönükken sahneden çıkar: açıkken her piksele maliyeti var. */
export function createRender(canvas, { torch = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false; // birden çok geçiş var; sayaç kare başına render() içinde sıfırlanır

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0, 0, 1);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.2, 400);
  camera.rotation.order = 'YXZ';

  // Olay ışıkları ve fişek: hem Three ışıkları hem de yağmur/sis bu değerleri okur.
  const uTime = { value: 0 };
  const lit = {
    uTime,
    uLightPos: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector3()) },
    uLightColor: { value: Array.from({ length: LIGHTS }, () => new THREE.Color(0, 0, 0)) },
    uFlarePos: { value: new THREE.Vector3(0, 0, -14) },
    uFlareColor: { value: new THREE.Color(0, 0, 0) },
  };

  const pool = lit.uLightPos.value.map(() => {
    const light = new THREE.PointLight(0xffffff, 0, 0, 2);
    scene.add(light);
    return { light, peak: 0, age: 1, duration: 1 };
  });

  // Gölge atan tek ışık: normalde ay, fişek yanarken fişek.
  const key = new THREE.DirectionalLight(0xffffff, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.04;
  key.shadow.bias = -0.0008;
  Object.assign(key.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 1, far: 70 });
  const hemi = new THREE.HemisphereLight(0x93aab0, 0x2b241b, 1.5);
  hemi.position.set(0, 1, 1.1); // kameraya eğik: çuval ve tahtanın ön yüzü siyaha gömülmez
  const fire = new THREE.DirectionalLight(0xff8c48, 0);
  scene.add(key, key.target, hemi, fire, fire.target);
  const beam = torch ? new THREE.SpotLight(0xffeccc, 95, 34, 0.4, 0.75, 1.5) : null;
  if (beam) { beam.visible = false; scene.add(beam, beam.target); }

  // Gökyüzü
  const skyUniforms = {
    ...mood, uTime, uGap: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uLift: { value: new THREE.Color(0, 0, 0) }, uNoise: { value: noiseTexture }, uFlicker: { value: 1 },
    uHorizon: { value: scene.fog.color }, uBlast: { value: new THREE.Vector4(0, 6, 20, 0) },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 20),
    new THREE.ShaderMaterial({ ...skyShader, uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 1; // opaklardan sonra: örtülen pikseller boyanmaz
  const envScene = new THREE.Scene();
  envScene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget = null;
  scene.add(sky);

  // Yağmur: tek draw call, hareket vertex shader'da.
  const RAIN = WEATHERS.storm.rain;
  const rainGeo = new THREE.InstancedBufferGeometry();
  rainGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  rainGeo.setIndex([0, 1, 2, 0, 2, 3]);
  rainGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: RAIN * 4 }, Math.random), 4));
  rainGeo.instanceCount = RAIN;
  const rainUniforms = { ...lit, uCenter: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(32, 16, 24) }, uRainColor: { value: new THREE.Color() }, uWind: { value: 0 }, uZoom: { value: 1 } };
  const rain = new THREE.Mesh(rainGeo, new THREE.ShaderMaterial({
    ...rainShader, uniforms: rainUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  rain.frustumCulled = false;
  rain.renderOrder = 5;
  scene.add(rain);

  // Fişeğin yanan çekirdeği
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ fog: false }));
  scene.add(core);

  // Son geçiş
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
  const bright = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();
  const pass = (shader, uniforms) => new THREE.ShaderMaterial({ ...shader, uniforms, depthTest: false, depthWrite: false });
  const brightPass = pass(brightShader, { tScene: { value: target.texture }, uTexel: { value: new THREE.Vector2() } });
  const finalPass = pass(finalShader, {
    ...lit, uNoise: { value: noiseTexture },
    tScene: { value: target.texture }, tBloom: { value: bright.texture }, tDepth: { value: target.depthTexture },
    uInvViewProj: { value: new THREE.Matrix4() }, uCam: { value: camera.position },
    uHurt: { value: 0 }, uSuppress: { value: 0 }, uLens: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 },
    uDirt: { value: new THREE.Vector4() }, uDrizzle: { value: 0 },
    uFeed: { value: new THREE.Vector3() }, uExposure: { value: 1 },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), finalPass);
  quad.frustumCulled = false;
  quadScene.add(quad);

  const opticModel = createOptic(), mark = new THREE.Vector3();
  const settings = { motion: 1, lens: 1, brightness: 1, exposure: 1 };
  const view = { weapon:'m416', x: 0, y: 0, z: 0, free: false, mode: 'cover', yaw: 0, pitch: 0, zoom: 1, optic: 'sniper', pos: new THREE.Vector3(), roll: 0, signal: 1 };
  const focus = new THREE.Vector3(); // gölge, yangın ve patlamaların çevresinde toplandığı yer
  let flying = false, snow = 0, reach = SHADOW; // snow: drona geçiş karıncalanması
  const pose = [...VIEWS.cover], speed = pose.map(() => 0);
  // rig: engelden sonraki yan, yukarı, geri. room: yanda ve geride açık kalan pay. ahead: ışıkların "ön" saydığı yön.
  const rig = pose.slice(0, 3), room = { side: 1, back: 1 }, ahead = { x: 0, z: -1 };
  const eye = new THREE.Vector3(), probe = new THREE.Vector3(), axis = new THREE.Vector3();
  const peek = { goal: 0, k: 0, eye: new THREE.Vector3(), at: new THREE.Vector3(), from: new THREE.Vector3(), dir: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4() };
  let obstacle = null, baked = false;
  let x = null, y = 0, z = 0, trauma = 0, time = 0, punch = 0, hold = 0; // hold: nişandaki el sallantısının payı
  let lastYaw = 0, lastPitch = 0, dragX = 0, dragY = 0; // dönüşte nişangâh gövdesinin geride kalması
  let raise = 0, scoped = null, zoom = 1, fade = 0, density = 0;
  let sun = TIMES.night, air = WEATHERS.rain, fireShare = 1, transition = null;
  const dirt = finalPass.uniforms.uDirt.value.set(0,0,0,0);
  const tone = new THREE.Color(), fromKey = new THREE.Color(), toKey = new THREE.Color();
  let night = 1, fogAmount = 0, storm = 0;
  const climate = { snow: 0, gust: 0, dust: 0, wet: 0, ash: 0, paper: 0 };
  let bolt = 0, nextBolt = 6, twin = false;
  let flareAge = FLARE_TIME, flareX = 0, flareY = 0, flareZ = -13;
  let nextBlast = 4, blast = 0, warmed = false, sheltered = false, gloom = 0, ghosting = false;

  const quality = createPace();
  /** Gerçek kare süresi (ms); yetişmiyorsa iç çözünürlük iner. */
  function pace(ms) { if (devicePixelRatio > 1 && quality.update(ms)) resize(); }
  function resize() {
    const w = Math.max(1, canvas.clientWidth || innerWidth), h = Math.max(1, canvas.clientHeight || innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality.ratio));
    renderer.setSize(w, h, false);
    const pw = canvas.width, ph = canvas.height;
    target.setSize(pw, ph);
    bright.setSize(Math.max(1, pw >> 2), Math.max(1, ph >> 2));
    brightPass.uniforms.uTexel.value.set(1 / pw, 1 / ph);
    const aspect = w / h;
    camera.aspect = aspect;
    finalPass.uniforms.uAspect.value = aspect;
    place();
  }

  const shoulder = () => Math.min(1, .55+.45*camera.aspect);

  function squeeze(k, open, want, dt) {
    const goal = clamp((open - GAP) / want, 0, 1);
    return Math.min(damp(k, goal, goal < k ? 30 : 4, dt), clamp((open - SKIN) / want, 0, 1));
  }
  /** Kamerayı duvardan uzak tutar. Yan ve geri ayrı ölçülür: askerin omzu duvara sürtünürken de kamera duvara girmez. */
  function fit(dt) {
    for (let i = 0; i < 3; i++) rig[i] = pose[i];
    if (!view.free || !obstacle) return;
    const cos = Math.cos(view.yaw), sin = Math.sin(view.yaw), side = pose[0] * shoulder(), back = pose[2];
    eye.set(x, y + Math.min(pose[1], 1.5), z);
    let far = side + GAP;
    room.side = squeeze(room.side, obstacle(eye, probe.set(x + far * cos, eye.y, z + far * sin)) * far, side, dt);
    eye.x += side * room.side * cos; eye.z += side * room.side * sin;
    far = back + GAP;
    // Kameranın iki yanından iki ışın: duvara dar açıyla sürtünen tek ışın geç çarpar, kamera duvara değer.
    let open = 1;
    for (let edge = -SKIN; edge <= SKIN; edge += 2 * SKIN) {
      axis.set(eye.x + edge * cos, eye.y, eye.z + edge * sin);
      probe.set(axis.x - far * sin, y + Math.max(.35, pose[1] - Math.sin(view.pitch) * back * .5), axis.z + far * cos);
      open = Math.min(open, obstacle(axis, probe));
    }
    room.back = squeeze(room.back, open * far, back, dt);
    rig[0] *= room.side; rig[2] *= room.back;
    rig[1] += .4 * (1 - Math.min(room.side, room.back)) * Math.min(1, back / 2); // sıkışınca miğferin üstünden bakar, asker kadrajı kapatmaz
  }

  /** Kamerayı askerin çevresine oturtur; bakış dönünce asker omuz yanında kalır, ekran ortasını kapatmaz. */
  function place() {
    const [side, up, back] = rig, [, , , fov, wide, roll] = pose, cos = Math.cos(view.yaw), sin = Math.sin(view.yaw);
    // Dik ekranda omuz payı küçülür ki asker kadrajda kalsın
    const ox = side * shoulder();
    camera.position.set((x ?? view.x) + ox * cos - back * sin, y + Math.max(0.35, up - Math.sin(view.pitch) * back * 0.5), (x === null ? view.z : z) + ox * sin + back * cos);
    // Dürbünde nefes gerçekten bakışı döndürür; aimRay da kameradan okur, mermi artının gösterdiği yere gider.
    const breath = scoped ? 0.0022 : 0;
    camera.rotation.set(view.pitch + breath * (Math.sin(time * 1.5) + 0.3 * Math.sin(time * 3.7)), -view.yaw + breath * 0.7 * Math.sin(time * 0.8 + 1), roll);
    const fromWidth = 2 * Math.atan(Math.tan(wide * DEG2RAD / 2) / camera.aspect) / DEG2RAD;
    camera.fov = Math.min(78, Math.max(fov, fromWidth));
    camera.near = scoped ? .12 : .2;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** yaw + sağ, pitch + yukarı (radyan). y isteğe bağlı: askerin bastığı zemin. free: bakış her yöne döner, ışık ve ufuk onu izler. 'fpv': pos dünya konumu, roll + sağa yatış. */
  function setView({ x: atX = view.x, y: atY = 0, z: atZ = 0, free = false, pos, fov = 60, roll = 0, signal = 1, mode = 'cover', yaw = 0, pitch = 0, weapon = 'm416', optic = 'sniper', zoom: by = mode === 'scope' ? OPTICS[optic].zoom : 1 }) {
    view.x = atX; view.y = atY; view.mode = mode; view.yaw = yaw; view.pitch = pitch; view.zoom = by; view.optic = optic;
    view.z = atZ; view.free = free; view.fov = fov;
    mood.uFogAir.value.y = free ? (mode === 'ghost' ? .01 : rig[2] + .8) : 0;
    if (free !== baked && !transition) bake();
    view.weapon = weapon; view.roll = roll; view.signal = signal;
    if (pos) view.pos.copy(pos);
  }

  /** Dron kamerası: uzun kenar 100° görür. */
  function fly() {
    camera.position.copy(view.pos);
    camera.rotation.set(view.pitch, -view.yaw, -view.roll);
    const wide = Math.tan(50 * DEG2RAD);
    camera.fov = 2 * Math.atan(wide / Math.max(camera.aspect, 1)) / DEG2RAD;
    camera.near = 0.12;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** Drona geçiş ve dönüş: 0.08 sn'de karıncalanır, kamera o anda yer değiştirir, 0.25 sn'de açılır. */
  function updateFeed(dt) {
    const want = view.mode === 'fpv';
    if (want === flying) snow = Math.max(0, snow - dt / 0.25);
    else if ((snow += dt / 0.08) >= 1) {
      snow = 1; flying = want;
      mood.uFogAir.value.x = flying ? 1 : 0;
      if (flying) { scoped = null; zoom = 1; hold = 0; }
      else { x = view.x; y = view.y; z = view.z; (VIEWS[view.mode] ?? VIEWS.walk).forEach((k, i) => { pose[i] = k; speed[i] = 0; if (i < 3) rig[i] = k; }); }
      setFog();
    }
    finalPass.uniforms.uFeed.value.set(flying || snow > 0 ? 1 : 0, clamp(Math.max(snow, flying ? 1 - view.signal : 0), 0, 1), flying ? 0.35 : 0);
  }

  /** Ekran ortasından geçen ışın; sarsıntı, tepme ve el sallantısı yalnızca çizimdedir, buraya girmez. */
  function aimRay(from, dir) {
    if (peek.k) { from.copy(peek.from); return dir.copy(peek.dir); }
    from.copy(camera.position);
    return camera.getWorldDirection(dir);
  }

  function updateScope() {
    scoped = view.mode === 'scope' ? view.optic : null;
    zoom = scoped ? view.zoom : 1;
  }

  let region = null, thin = 0;
  /** Havadayken sis incelir (0..1): inilecek yer yukarıdan seçilsin. */
  function setThin(k) { if (k !== thin) { thin = k; if (!flying) mood.uFogAir.value.x = Math.min(1, k); setFog(); } }
  function setFog() {
    const d = density * (region?.fog ?? 1) * (1 - .82 * thin);
    Object.assign(mood.uMoodFog.value, { x: d * 0.4, y: d * 1.35 * (1 + .22 * (region?.town ?? 0)), z: THREE.MathUtils.lerp(sun.haze,4,fogAmount), w: 41 - fogAmount * 14 });
  }

  const correction = new THREE.Vector2();
  // Omuz ile göz arasındaki kayma, aynı dünya noktasının üstünde kalacak şekilde telafi edilir.
  function updateCamera(dt, range = 0) {
    correction.set(0,0);
    updateFeed(dt);
    if (flying !== (view.mode === 'fpv')) return; // karıncalanma kapanana dek eski görüntü donuk kalır
    if (flying) { fly(); punch = 0; return; }
    if (view.mode === 'ghost') { // geliştirici kamerası: askerden bağımsız, sarsıntısız
      scoped = null; zoom = 1; hold = punch = 0; ghosting = true;
      x = view.x; y = view.y; z = view.z;
      camera.position.copy(view.pos); camera.rotation.set(view.pitch, -view.yaw, -view.roll);
      camera.fov = view.fov; camera.near = .2;
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      return;
    }
    if (ghosting) { ghosting = false; x = view.x; y = view.y; z = view.z; lastYaw = view.yaw; lastPitch = view.pitch; }
    updateScope();
    raise = scoped ? Math.min(1,raise + dt*9) : 0;
    z = x === null ? view.z : damp(z, view.z, 14, dt);
    x = x === null ? view.x : damp(x, view.x, 14, dt);
    y = damp(y, view.y, 10, dt);
    // Kritik sönümlü yay: 0.2 sn'de oturur, aşmaz. Ölünce ağır ağır iner.
    const w = view.mode === 'dead' ? 2.6 : 24, k = Math.exp(-w * dt), goal = VIEWS[scoped ? 'scope' : view.mode === 'scope' ? 'aim' : view.mode === 'fpv' ? 'cover' : view.mode];
    const side = rig[0], up = rig[1], back = rig[2];
    for (let i = 0; i < pose.length; i++) {
      const d = pose[i] - goal[i], step = (speed[i] + w * d) * dt;
      speed[i] = (speed[i] - w * step) * k;
      pose[i] = goal[i] + (d + step) * k;
    }
    fit(dt);
    if (range > 0 && (Math.abs(rig[2]-back) > .00001 || view.free && Math.abs(rig[0]-side) > .00001)) {
      const width = shoulder();
      const distance = clamp(range,10,110);
      const forward = Math.cos(view.pitch)*distance-back;
      const lateral = side*width, next = rig[0]*width;
      const ground = Math.sqrt(forward*forward+lateral*lateral-next*next);
      const height = up + Math.sin(view.pitch)*(distance-.5*back) - rig[1];
      const pitch = Math.atan2(height+.5*Math.sin(view.pitch)*rig[2],ground+rig[2]);
      correction.set(Math.atan2(lateral,forward)-Math.atan2(next,ground),pitch-view.pitch);
      view.yaw += correction.x;
      view.pitch += correction.y;
    }
    hold = damp(hold, view.mode === 'aim' ? 1 : 0, 8, dt);
    punch *= Math.exp(-dt * 16);
    if (dt > 0) {
      dragX = damp(dragX, clamp((lastYaw - view.yaw) / dt * 0.02, -0.045, 0.045), 13, dt);
      dragY = damp(dragY, clamp((lastPitch - view.pitch) / dt * 0.02, -0.045, 0.045), 13, dt);
    }
    lastYaw = view.yaw; lastPitch = view.pitch;
    place();
    leanIn(dt);
  }
  /** Eldeki şarjöre yaklaşma: k 0..1, kamera omuzdan göze kayar ve focus'a bakar. Nişan ışını omuzda kalır. */
  function setPeek(k, eyeAt, focus) { peek.goal = k; if (k) { peek.eye.copy(eyeAt); peek.at.copy(focus); } }
  function leanIn(dt) {
    peek.k = scoped ? 0 : damp(peek.k, peek.goal, 16, dt);
    if (peek.k < 0.003) { peek.k = 0; return; }
    peek.from.copy(camera.position); camera.getWorldDirection(peek.dir);
    peek.q.setFromRotationMatrix(peek.m.lookAt(peek.eye, peek.at, camera.up));
    camera.position.lerp(peek.eye, peek.k); camera.quaternion.slerp(peek.q, peek.k);
    camera.fov += (PEEK_FOV - camera.fov) * peek.k; camera.near = 0.08;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  function updateLights(dt) {
    pool.forEach((slot, i) => {
      slot.age += dt;
      const k = Math.max(0, 1 - slot.age / slot.duration);
      const power = slot.peak * k * k;
      slot.light.intensity = power;
      lit.uLightColor.value[i].copy(slot.light.color).multiplyScalar(power);
    });
  }

  function settle(axis) {
    const texel = 2 * reach / 1024, at = key.target.position.dot(axis);
    key.target.position.addScaledVector(axis, Math.round(at / texel) * texel - at);
  }
  function updateFlare(dt, flicker) {
    flareAge += dt;
    const u = flareAge / FLARE_TIME;
    const power = u < 1 ? smoothstep(flareAge, 0, 0.5) * (1 - smoothstep(u, 0.82, 1)) * (0.88 + 0.12 * flicker) : 0;
    const pos = lit.uFlarePos.value;
    pos.set(flareX + Math.sin(flareAge * 0.7) * 0.5 - flareAge * 0.22, flareY + 9.6 - 6.4 * Math.min(u, 1), flareZ);
    lit.uFlareColor.value.copy(FLARE_TINT).multiplyScalar(power);
    core.scale.setScalar(power > 0 ? 1 : 1e-4); // gizlenmez: ilk fişekte shader derlenip takılmasın
    core.position.copy(pos);
    core.material.color.copy(FLARE_TINT).multiplyScalar(14 * power);

    // Güneş/ay, fişek açılırken söner; ışık yön değiştirirken karanlık olduğundan sıçrama görünmez.
    const asFlare = night > .5 && power > 0.12; // gündüz fişek gölge atacak kadar parlak değil
    if (asFlare) {
      key.color.copy(FLARE_TINT);
      // Serbest kipte uzaklık ve yön oyuncudan ölçülür: bakış dönünce fişeğin ışığı kıpırdamaz.
      const off = view.free ? Math.max(0, Math.hypot(flareX - x, flareZ - z) - 13) : flareX - focus.x;
      key.intensity = 1.5 * (power - 0.12) / (1 + (off / 16) ** 2);
      if (view.free) v.set(pos.x - x, pos.y - y - .8, pos.z - z).setLength(1); else v.copy(pos).sub(key.target.position).setLength(1);
    } else {
      key.color.copy(tone);
      key.intensity = sun.power * air.sun * (night > .5 ? 1 - power / 0.12 : 1);
      v.copy(mood.uSunDir.value);
      if (view.free) {
        // Güneş arkaya geçince önden vuran ışık duvarları ağartmasın: karanlık hava her yönde aynı kalır
        key.intensity *= 1 - 0.45 * smoothstep(-ahead.x * v.x - ahead.z * v.z, -0.2, 1);
        // Odak bakışla gezer: ışığın kendi düzleminde teksele oturmazsa gölge kenarları kaynar.
        settle(axis.set(v.z, 0, -v.x).normalize());
        settle(axis.cross(v).negate());
      }
    }
    key.position.copy(key.target.position).addScaledVector(v, 15 + reach);
    const lift = skyUniforms.uLift.value.copy(FLARE_TINT).multiplyScalar(0.036 * power);
    lift.r += BOLT_TINT.r * 0.16 * bolt; lift.g += BOLT_TINT.g * 0.16 * bolt; lift.b += BOLT_TINT.b * 0.16 * bolt;
    scene.fog.color.setRGB(...sun.fog).multiplyScalar(air.light).add(lift);
    if (region) scene.fog.color.multiply(region);
    rainUniforms.uRainColor.value.copy(scene.fog.color).multiplyScalar(0.5);
    const dim = (1 - 0.72 * gloom) * (region?.light ?? 1); // çatı altında gökten ışık gelmez
    hemi.intensity = (sun.hemi * air.light + 5 * bolt) * dim;
    scene.environmentIntensity = (1 + 0.5 * power + 2 * bolt) * dim;
  }

  // Geçiş sırasında yalnız ışıklar ve uniform'lar güncellenir. Ortam haritası bir kez alınır.
  let current = { time: 'night', weather:'rain' };
  function setMood(next, duration = 0) {
    const end = { time: next.time ?? 'night', weather: next.weather ?? 'rain' };
    transition = { start: current, end, duration, age: 0 };
    current = end;
    nextBolt = 4 + Math.random() * 6; bolt = 0;
    blendMood(0);
  }
  function blendMood(dt) {
    const { start, end, duration } = transition;
    const k = duration ? smoothstep(transition.age += dt, 0, duration) : 1;
    const mix = (a,b) => THREE.MathUtils.lerp(+a,+b,k);
    const a = TIMES[start.time], b = TIMES[end.time], c = WEATHERS[start.weather], d = WEATHERS[end.weather];
    const colors = (p,q) => p.map((v,i) => mix(v,q[i]));
    sun = { fog:colors(a.fog,b.fog), cloud:colors(a.cloud,b.cloud), gap:colors(a.gap,b.gap),
      sun:colors(a.sun,b.sun), glow:colors(a.glow,b.glow), power:mix(a.power,b.power),
      haze:mix(a.haze,b.haze), hemi:mix(a.hemi,b.hemi), fire:mix(a.fire,b.fire), density:mix(a.density,b.density) };
    tone.lerpColors(fromKey.set(a.key),toKey.set(b.key),k);
    air = { wet:mix(c.wet,d.wet), wind:mix(c.wind,d.wind), rain:Math.round(mix(c.rain,d.rain)),
      sun:mix(c.sun,d.sun), light:mix(c.light,d.light), density:mix(c.density,d.density) };
    night = mix(a === TIMES.night,b === TIMES.night);
    mood.uLamp.value = mix(a.lamp,b.lamp);
    fogAmount = mix(c === WEATHERS.fog,d === WEATHERS.fog);
    storm = mix(c.wind > 4, d.wind > 4);
    climate.gust = mix(c === WEATHERS.gale,d === WEATHERS.gale);
    climate.dust = mix(a === TIMES.noon && c === WEATHERS.dry,b === TIMES.noon && d === WEATHERS.dry);
    climate.wet = air.wet;
    climate.snow = mood.uFrost.value = mix(c === WEATHERS.winter,d === WEATHERS.winter);
    finalPass.uniforms.uDrizzle.value = air.rain / RAIN;
    // Siste 25 m, diğer havalarda 40 m'deki silüet seçilir: yoğunluğun tavanı var
    density = THREE.MathUtils.lerp(Math.min(.030, sun.density * air.density), .044, fogAmount);
    setFog();
    const [sx, sy, sz, w] = sun.sun, len = Math.hypot(sx, sy, sz), [r, g, blue] = sun.glow;
    Object.assign(mood.uSunDir.value, { x: sx / len, y: sy / len, z: sz / len, w });
    Object.assign(mood.uSunGlow.value, { x: r * air.sun, y: g * air.sun, z: blue * air.sun });
    Object.assign(mood.uWet.value, { x: air.wet, y: Math.min(1,air.rain/1650) });
    skyUniforms.uGap.value.setRGB(...sun.gap).multiplyScalar(air.light);
    skyUniforms.uCloud.value.setRGB(...sun.cloud).multiplyScalar(air.light);
    scene.fog.color.setRGB(...sun.fog).multiplyScalar(air.light);
    fireShare = sun.fire;
    rainGeo.instanceCount = air.rain;
    rain.visible = air.rain > 0 && !sheltered;
    rainUniforms.uWind.value = air.wind;
    if (k < 1) return;
    transition = null;
    bake();
  }
  /** Ortam haritasını gökyüzünden alır. */
  function bake() {
    baked = view.free;
    skyUniforms.uFlicker.value = fireShare;
    skyUniforms.uBlast.value.w = 0;
    skyUniforms.uLift.value.setRGB(0, 0, 0);
    sky.position.set(0, 0, 0);
    envScene.add(sky);
    const old = envTarget;
    envTarget = pmrem.fromScene(envScene, 0, 1, 400);
    scene.environment = envTarget.texture;
    old?.dispose();
    scene.add(sky);
  }

  function track(dt, t, range) {
    time = t;
    updateCamera(dt,range);
    return correction;
  }

  function update(dt, t, tracked = false) {
    time = t;
    uTime.value = t % 3600;
    if (transition) blendMood(dt);
    gloom += ((sheltered ? 1 : 0) - gloom) * Math.min(1, dt * 2.5);
    const wash = 1 + finalPass.uniforms.uDrizzle.value * 1.5;
    dirt.x = Math.max(0,dirt.x - dt * wash * .078);
    dirt.y = Math.max(0,dirt.y - dt * wash * .067);
    dirt.z = Math.max(0,dirt.z - dt * wash * .17);
    if (!tracked) updateCamera(dt);
    ahead.x = view.free ? Math.sin(view.yaw) : 0; ahead.z = view.free ? -Math.cos(view.yaw) : -1;
    hemi.position.set(-1.1 * ahead.x, 1, -1.1 * ahead.z);
    sky.position.copy(camera.position);
    // Yağmur kutusu kameranın önünde, bakış yönünde durur
    camera.getWorldDirection(v);
    if (flying) focus.set(camera.position.x + v.x * 12, 0, camera.position.z + v.z * 12); else focus.set(x + 6 * ahead.x, 0, z + 6 * ahead.z);
    const ground = view.free ? y : 0;
    reach = flying ? SHADOW + 8 * Math.round(Math.max(0, camera.position.y) / 8) : SHADOW;
    rainUniforms.uCenter.value.copy(camera.position).addScaledVector(v, rainUniforms.uSize.value.z / 2 + 1.5);

    // Şimşek: iki vuruşlu çakma
    if (storm > .5) {
      nextBolt -= dt;
      if (nextBolt < 0) {
        if (!twin) api.onThunder?.();
        bolt = 0.5 + Math.random() * 0.5;
        twin = !twin && Math.random() < 0.6;
        nextBolt = twin ? 0.13 : 7 + Math.random() * 12;
      }
    }
    bolt *= Math.exp(-dt * 9);

    const flicker = 0.5 + 0.27 * Math.sin(t * 7.3) + 0.23 * Math.sin(t * 12.7 + Math.sin(t * 3.1) * 2);
    skyUniforms.uFlicker.value = scene.fog.far = (0.8 + 0.35 * flicker) * fireShare;
    scene.fog.near = uTime.value;
    let fx = 0, sum = 0;
    for (const at of FIRES) { const w = 1 / (1 + ((at - focus.x) / 25) ** 4); fx += at * w; sum += w; }
    if (view.free) { // her yönde uzak bir yangın var: sıcak kenar ışığı hep karşıdan gelir
      fire.position.set(focus.x + 60 * ahead.x, ground + 14, focus.z + 60 * ahead.z);
      fire.target.position.set(focus.x, ground, focus.z);
    } else {
      fire.position.set(fx / sum, 14, -60);
      fire.target.position.set(focus.x, 0, 0);
    }
    fire.intensity = (0.03 + 0.03 * flicker) * fireShare;

    // Uzak patlamalar
    nextBlast -= dt;
    if (nextBlast < 0) {
      nextBlast = 3 + Math.random() * 9;
      blast = 0.35 + Math.random() * 0.65;
      const from = view.free ? view.yaw * RING : focus.x;
      skyUniforms.uBlast.value.set(from + (Math.random() - 0.5) * (view.free ? 260 : 130), Math.random() * 6, 9 + Math.random() * 16, 0);
      api.onDistant?.(skyUniforms.uBlast.value.x-from,blast);
    }
    blast *= Math.exp(-dt * 5);
    skyUniforms.uBlast.value.w = blast * 0.55;

    // Gölge haritası teksele oturur, yürürken gölge kenarı titremez.
    const texel = 2 * reach / 1024, lens = key.shadow.camera;
    if (lens.right !== reach) { Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach, far: 53 + reach }); lens.updateProjectionMatrix(); }
    key.target.position.set(Math.round(focus.x / texel) * texel, ground + 0.8, Math.round(focus.z / texel) * texel);
    updateLights(dt);
    updateFlare(dt, flicker);
    trauma = Math.max(0, trauma - dt * 1.5);
  }

  /** Gizli ve kadraj dışı her şeyi açılışta bir kez çizer: shader ve gölge türevleri savaşın ortasında derlenip oyunu dondurmasın. */
  function warm() {
    const kept = [], lamp = beam?.visible;
    scene.traverse((o) => { if (!o.isLight) { kept.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } });
    // İkişer kez: gölge geçişi türevini bir önceki karenin ışıklarına göre seçer
    for (const on of beam ? [!lamp, !lamp, lamp, lamp] : [null, null]) { if (beam) beam.visible = on; renderer.render(scene, camera); }
    for (const [o, visible, culled] of kept) { o.visible = visible; o.frustumCulled = culled; }
    for (const p of renderer.info.programs) p.usedTimes++; // son kullanıcısı silinince atılıp yeniden derlenmesin
  }
  function render() {
    finalPass.uniforms.uFade.value = fade;
    basePos.copy(camera.position);
    baseQuat.copy(camera.quaternion);
    // Sarsıntı yalnızca çizim sırasında vardır; aimRay etkilenmez.
    const calm = (reducedMotion.matches ? 0.2 : 1) * settings.motion, s = trauma * trauma * calm;
    // El sallantısı kaydırma ve yatıştır, bakışı döndürmez: nişangâhın gösterdiği yer aimRay ile aynı kalır.
    camera.translateX(0.009 * hold * calm * (Math.sin(time * 1.15) + 0.5 * Math.sin(time * 2.7 + 1)));
    camera.translateY(0.007 * hold * calm * (Math.sin(time * 1.7 + 2) + 0.4 * Math.sin(time * 3.1)));
    camera.translateZ(0.045 * punch * calm);
    // Görüntü silahın dönüşünü kısa bir gecikmeyle izler.
    const inertia = (scoped ? .31 : .64) * calm;
    camera.rotateY(-dragX * inertia);
    camera.rotateX(dragY * inertia + 0.0035 * punch * calm);
    camera.rotateZ((dragX * .48 - .0035 * punch) * calm);
    camera.rotateZ(0.004 * hold * calm * Math.sin(time * 0.9));
    if (s > 0) {
      camera.position.x -= ahead.z * 0.16 * s * Math.sin(time * 47);
      camera.position.z += ahead.x * 0.16 * s * Math.sin(time * 47);
      camera.position.y += 0.14 * s * Math.sin(time * 59 + 1);
      camera.rotateZ(0.022 * s * Math.sin(time * 41 + 2));
    }
    camera.updateMatrixWorld();
    const lens = flying ? 0 : .18 * settings.lens;
    finalPass.uniforms.uLens.value = lens;
    finalPass.uniforms.uExposure.value = settings.exposure * (1.09 - .065 * Math.min(1,punch) - bolt * .23);
    mark.set(0, 0, -25).applyQuaternion(baseQuat).add(basePos).project(camera);
    const stretch = 1 / (1 - .25 * lens);
    if (!flying) api.onAim?.(mark.x * stretch, mark.y * stretch);
    finalPass.uniforms.uInvViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();

    renderer.info.reset();
    renderer.setRenderTarget(target);
    if (!warmed) { warm(); warmed = true; }
    renderer.render(scene, camera);
    if (scoped) {
      // Mercekteki ikinci kamera doğrudan nişan doğrultusunu izler.
      camera.position.copy(basePos);
      camera.quaternion.copy(baseQuat);
      opticModel.draw(renderer,target,scene,camera,view.weapon,scoped,zoom,mark,dragX*calm,dragY*calm,punch*calm,
        settings.brightness, sun.hemi * air.light * .38, (1-raise)**3 * calm);
    }
    quad.material = brightPass;
    renderer.setRenderTarget(bright);
    renderer.render(quadScene, quadCamera);
    quad.material = finalPass;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, quadCamera);

    camera.position.copy(basePos);
    camera.quaternion.copy(baseQuat);
    camera.updateMatrixWorld();
  }

  /** intensity kandela: namlu alevi ~50, bomba ~250, top mermisi ~600. */
  function flash(pos, color, intensity, duration) {
    let i = 0;
    pool.forEach((slot, j) => { if (slot.light.intensity < pool[i].light.intensity) i = j; });
    const slot = pool[i];
    slot.light.color.set(color);
    slot.light.position.set(pos.x - 0.35 * ahead.x, pos.y, pos.z - 0.35 * ahead.z); // biraz kameraya: ateş edenin kameraya bakan yüzü de aydınlanır
    lit.uLightPos.value[i].copy(slot.light.position);
    slot.peak = intensity;
    slot.duration = Math.max(duration, 0.001);
    slot.age = 0;
    slot.light.intensity = intensity;
    lit.uLightColor.value[i].copy(slot.light.color).multiplyScalar(intensity);
  }

  /** Uzak patlama: ufku aydınlatır. Serbest kipte (atX, atZ) dünya yeridir; atZ yoksa atX - x bakışın sağına uzaklıktır. */
  function horizon(atX, power, atZ) {
    if (view.free) {
      const arc = atZ === undefined ? view.yaw * RING + (atX - x) * 2.5 : RING * Math.atan2(atX - x, z - atZ);
      nextBlast = 3 + Math.random() * 9;
      blast = power;
      api.onDistant?.(RING * Math.sin(arc / RING - view.yaw), power * .55);
      skyUniforms.uBlast.value.set(arc, 5, 22, 0);
      return;
    }
    nextBlast = 3 + Math.random() * 9;
    blast = power;
    api.onDistant?.((atX-x)*2.5,power*.55);
    // Patlama z=-130'da: yön korunur, kadrajın dışına taşmaz
    skyUniforms.uBlast.value.set(x + (atX - x) * 2.5, 5, 22, 0);
  }
  /** Dünya yeri. Serbest kipte atZ verilmeli; verilmezse oyuncunun 13 m kuzeyidir. */
  function flare(atX, atZ = z - 13) { flareX = atX; flareZ = atZ; flareY = view.free ? y : 0; flareAge = 0; }
  /** fn(from, to) → 0..1: doğru parçasının engele kadar açık payı. Yalnız serbest kipte sorulur. */
  function setObstacle(fn) { obstacle = fn; }
  function shake(amount) { trauma = Math.min(1, trauma + amount); }
  /** 1 = tek M416 atışı. Yalnızca görüntü; nişanın sıçramasını oyun yapar. */
  function kick(amount) { punch = Math.min(3, punch + amount); }
  function setHurt(k) { finalPass.uniforms.uHurt.value = k; }
  function setSuppress(k) { finalPass.uniforms.uSuppress.value = clamp(k, 0, 1); }
  function setFade(k) { fade = k; }
  /** Fener: from noktasından to'ya bakar; from yoksa söner. */
  function setTorch(from, to) {
    beam.visible = !!from;
    if (from) { beam.position.copy(from); beam.target.position.copy(to); beam.target.updateMatrixWorld(); }
  }
  /** Çatı altı: yağmur çizilmez, ortam kararır. */
  function setShelter(on) { sheltered = on; rain.visible = air.rain > 0 && !on; }

  setMood({});
  resize();
  const api = {
    settings, track, climate,
    setRegion(next) {
      region = next;
      climate.ash = sheltered ? 0 : region.ash;
      climate.paper = sheltered ? 0 : region.paper * (1 - .7 * finalPass.uniforms.uDrizzle.value); // yağmur kâğıdı yere yapıştırır
      mood.uFogAir.value.z = 1;
      setFog();
      rainUniforms.uWind.value = air.wind * region.wind;
    },
    soil(blood,mud,dust) {
      if (Math.max(dirt.x,dirt.y,dirt.z) < .05) dirt.w = Math.random()*7;
      dirt.set(Math.max(dirt.x,blood),Math.max(dirt.y,mud),Math.max(dirt.z,dust),dirt.w);
    },
    clearEffects() {
      dirt.set(0,0,0,0); trauma = punch = blast = 0; flareAge = FLARE_TIME;
      for (const slot of pool) slot.peak = 0;
    },
    /** Ekrandaki nişangâh ya da null; doluyken oyun askeri gizlemeli (hızlı dönüşte namlusu kadraja girer). */
    get scoped() { return scoped; },
    renderer, scene, camera, pace, setView, setPeek, setObstacle, update, render, resize, aimRay, setMood, flash, flare, horizon, shake, kick, setHurt, setSuppress, setFade, setThin, setShelter, setTorch,
  };
  return api;
}
