import * as THREE from 'three';
import { LIGHTS, OPTICS, brightShader, drawOptic, finalShader, mood, noiseTexture, opticBody, opticMark, rainShader, skyShader } from './shaders.js';

const FLARE_TINT = new THREE.Color(1.0, 0.86, 0.66);
const BOLT_TINT = new THREE.Color(0.80, 0.90, 1.0);
const FLARE_TIME = 12;
const FIRES = [-34, 47, 160]; // shaders.js'teki büyük yangınların x'i
const SHADOW = 17; // gölge haritasının yarı genişliği (m); dron yükseldikçe büyür

// Askere göre kamera: sağa, yukarı, geriye (m), dikey görüş açısı, en az yatay görüş açısı (dik ekran), yatış
const VIEWS = {
  cover: [0.35, 2.0, 4.0, 45, 40, 0],
  aim: [0.55, 1.7, 1.6, 36, 34, 0],
  scope: [0.07, 1.55, 0.1, 36, 34, 0],
  run: [0.25, 2.2, 5.0, 50, 46, 0],
  dead: [0.45, 0.5, 2.7, 45, 40, 0.24],
};

// fog/gap/cloud: ufuk, bulut aralığı, bulut. sun: yön + hâlenin darlığı. density: asker boyunda metre başına sis.
const TIMES = {
  morning: { fog: [0.092, 0.104, 0.108], gap: [0.060, 0.070, 0.075], cloud: [0.112, 0.124, 0.128], sun: [0.40, 0.30, -0.87, 5], glow: [0.050, 0.048, 0.040], key: 0xd6dcd8, power: 1.0, hemi: 3.0, density: 0.028, haze: 9, fire: 0.25 },
  noon: { fog: [0.104, 0.110, 0.110], gap: [0.078, 0.084, 0.086], cloud: [0.128, 0.134, 0.134], sun: [-0.35, 0.80, -0.50, 3], glow: [0.020, 0.020, 0.019], key: 0xdde2e0, power: 1.3, hemi: 3.6, density: 0.017, haze: 16, fire: 0.15 },
  evening: { fog: [0.062, 0.057, 0.051], gap: [0.026, 0.029, 0.032], cloud: [0.076, 0.069, 0.061], sun: [0.24, 0.17, -0.96, 34], glow: [0.36, 0.235, 0.135], key: 0xf0c098, power: 5, hemi: 1.4, density: 0.019, haze: 12, fire: 0.5 },
  night: { fog: [0.040, 0.050, 0.052], gap: [0.005, 0.008, 0.0105], cloud: [0.062, 0.078, 0.081], sun: [-0.42, 0.40, -0.82, 26], glow: [0.075, 0.095, 0.105], key: 0xccdff5, power: 1.7, hemi: 1.5, density: 0.020, haze: 22, fire: 1 },
};
// light: bulutun geçirdiği ışık, sun: güneş/ay ve hâlesi
const WEATHERS = {
  dry: { light: 1, sun: 1, density: 1, wet: 0.45, rain: 0, wind: 0 },
  rain: { light: 0.88, sun: 0.6, density: 1.15, wet: 0.85, rain: 1700, wind: 1.7 },
  storm: { light: 0.72, sun: 0.35, density: 1.35, wet: 1, rain: 4200, wind: 4.2 },
  fog: { light: 0.95, sun: 0.35, density: 1, wet: 0.6, rain: 0, wind: 0 },
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const { clamp, damp, smoothstep, DEG2RAD } = THREE.MathUtils;

const v = new THREE.Vector3();
const basePos = new THREE.Vector3();
const baseQuat = new THREE.Quaternion();
export function createRender(canvas) {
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
    uHurt: { value: 0 }, uSuppress: { value: 0 }, uScope: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 },
    tBody: { value: opticBody }, tMark: { value: opticMark }, uMark: { value: new THREE.Vector2() }, uBodyAt: { value: new THREE.Vector2() },
    uFeed: { value: new THREE.Vector3() }, uOptic: { value: new THREE.Vector3() }, uBodyLight: { value: 1 },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), finalPass);
  quad.frustumCulled = false;
  quadScene.add(quad);

  const view = { x: 0, y: 0, mode: 'cover', yaw: 0, pitch: 0, zoom: 1, optic: 'sniper', pos: new THREE.Vector3(), roll: 0, signal: 1 };
  const focus = new THREE.Vector3(); // gölge, yangın ve patlamaların çevresinde toplandığı yer
  let flying = false, snow = 0, reach = SHADOW; // snow: drona geçiş karıncalanması
  const pose = [...VIEWS.cover], speed = pose.map(() => 0);
  let x = null, y = 0, trauma = 0, time = 0, punch = 0, hold = 0; // hold: nişandaki el sallantısının payı
  let lastYaw = 0, lastPitch = 0, dragX = 0, dragY = 0; // dönüşte nişangâh gövdesinin geride kalması
  let scoped = null, shut = 0, zoom = 1, fade = 0, density = 0; // scoped: gözün içinden baktığı nişangâh; shut: girip çıkarken kararma
  let sun = TIMES.night, air = WEATHERS.rain, fireShare = 1;
  let bolt = 0, nextBolt = 6, twin = false;
  let flareAge = FLARE_TIME, flareX = 0;
  let nextBlast = 4, blast = 0, warmed = false;

  function resize() {
    const w = Math.max(1, canvas.clientWidth || innerWidth), h = Math.max(1, canvas.clientHeight || innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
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

  /** Kamerayı askerin çevresine oturtur; bakış dönünce asker omuz yanında kalır, ekran ortasını kapatmaz. */
  function place() {
    const [side, up, back, fov, wide, roll] = pose, cos = Math.cos(view.yaw), sin = Math.sin(view.yaw);
    // Dik ekranda omuz payı küçülür ki asker kadrajda kalsın
    const ox = side * Math.min(1, 0.55 + 0.45 * camera.aspect);
    camera.position.set((x ?? view.x) + ox * cos - back * sin, y + Math.max(0.35, up - Math.sin(view.pitch) * back * 0.5), ox * sin + back * cos);
    // Dürbünde nefes gerçekten bakışı döndürür; aimRay da kameradan okur, mermi artının gösterdiği yere gider.
    const breath = scoped ? 0.0022 : 0;
    camera.rotation.set(view.pitch + breath * (Math.sin(time * 1.5) + 0.3 * Math.sin(time * 3.7)), -view.yaw + breath * 0.7 * Math.sin(time * 0.8 + 1), roll);
    const fromWidth = 2 * Math.atan(Math.tan(wide * DEG2RAD / 2) / camera.aspect) / DEG2RAD;
    camera.fov = 2 * Math.atan(Math.tan(Math.min(78, Math.max(fov, fromWidth)) * DEG2RAD / 2) / zoom) / DEG2RAD;
    camera.near = !scoped ? 0.2 : zoom > 1 ? 1.5 : 0.85; // askerin eli ve silahı kırpılır; 1x'te siper (0.9 m) kalır
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** yaw + sağ, pitch + yukarı (radyan). y isteğe bağlı: askerin bastığı zemin. 'fpv': pos dünya konumu, roll + sağa yatış. */
  function setView({ x: atX = view.x, y: atY = 0, pos, roll = 0, signal = 1, mode = 'cover', yaw = 0, pitch = 0, optic = 'sniper', zoom: by = mode === 'scope' ? OPTICS[optic].zoom : 1 }) {
    view.x = atX; view.y = atY; view.mode = mode; view.yaw = yaw; view.pitch = pitch; view.zoom = by; view.optic = optic;
    view.roll = roll; view.signal = signal;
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
      if (flying) { scoped = null; shut = 0; zoom = 1; hold = 0; finalPass.uniforms.uScope.value = 0; }
      else { x = view.x; y = view.y; VIEWS[view.mode].forEach((k, i) => { pose[i] = k; speed[i] = 0; }); }
      setFog();
    }
    finalPass.uniforms.uFeed.value.set(flying || snow > 0 ? 1 : 0, clamp(Math.max(snow, flying ? 1 - view.signal : 0), 0, 1), flying ? 0.35 : 0);
  }

  /** Ekran ortasından geçen ışın; sarsıntı, tepme ve el sallantısı yalnızca çizimdedir, buraya girmez. */
  function aimRay(from, dir) {
    from.copy(camera.position);
    return camera.getWorldDirection(dir);
  }

  /** Dürbüne geçiş kararma altında bir anda olur: 0.06 sn kapanır, 0.09 sn açılır. */
  function updateScope(dt) {
    const want = view.mode === 'scope' ? view.optic : null;
    if (want === scoped) shut = Math.max(0, shut - dt / 0.09);
    else if ((shut += dt / 0.06) >= 1) {
      shut = 1; scoped = want; zoom = view.zoom; hold = 0;
      VIEWS[view.mode].forEach((k, i) => { pose[i] = k; speed[i] = 0; });
      finalPass.uniforms.uScope.value = scoped ? 1 : 0;
      if (scoped) {
        const { blur, tint, gain } = OPTICS[scoped];
        drawOptic(scoped);
        finalPass.uniforms.uOptic.value.set(blur, tint, gain);
      }
      setFog();
    }
    if (want === scoped) zoom = scoped ? view.zoom : damp(zoom, view.mode === 'aim' ? view.zoom : 1, 16, dt);
    // Dar açıda damla aynı irilikte ve sıklıkta görünsün
    rainUniforms.uZoom.value = scoped ? zoom : 1;
    if (scoped) rainUniforms.uSize.value.set(10, 6, 24); else rainUniforms.uSize.value.set(32, 16, 24);
  }

  function setFog() {
    const foggy = air === WEATHERS.fog, power = scoped ? zoom : 1, d = density * Math.max(0.55, 1.15 - 0.15 * power); // dürbün uzaktaki pusu inceltir
    Object.assign(mood.uMoodFog.value, { x: d * 0.4, y: d * 1.65, z: foggy ? 4 : sun.haze, w: foggy && power < 2 ? 27 : 41 });
  }

  function updateCamera(dt) {
    updateFeed(dt);
    if (flying !== (view.mode === 'fpv')) return; // karıncalanma kapanana dek eski görüntü donuk kalır
    if (flying) { fly(); punch = 0; return; }
    updateScope(dt);
    x = x === null ? view.x : damp(x, view.x, 14, dt);
    y = damp(y, view.y, 10, dt);
    // Kritik sönümlü yay: 0.2 sn'de oturur, aşmaz. Ölünce ağır ağır iner.
    const w = view.mode === 'dead' ? 2.6 : 24, k = Math.exp(-w * dt), goal = VIEWS[scoped ? 'scope' : view.mode === 'scope' ? 'aim' : view.mode === 'fpv' ? 'cover' : view.mode];
    for (let i = 0; i < pose.length; i++) {
      const d = pose[i] - goal[i], step = (speed[i] + w * d) * dt;
      speed[i] = (speed[i] - w * step) * k;
      pose[i] = goal[i] + (d + step) * k;
    }
    hold = damp(hold, view.mode === 'aim' ? 1 : 0, 8, dt);
    punch *= Math.exp(-dt * 16);
    if (dt > 0) {
      dragX = damp(dragX, clamp((lastYaw - view.yaw) / dt * 0.02, -0.045, 0.045), 13, dt);
      dragY = damp(dragY, clamp((lastPitch - view.pitch) / dt * 0.02, -0.045, 0.045), 13, dt);
    }
    lastYaw = view.yaw; lastPitch = view.pitch;
    place();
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

  function updateFlare(dt, flicker) {
    flareAge += dt;
    const u = flareAge / FLARE_TIME;
    const power = u < 1 ? smoothstep(flareAge, 0, 0.5) * (1 - smoothstep(u, 0.82, 1)) * (0.88 + 0.12 * flicker) : 0;
    const pos = lit.uFlarePos.value;
    pos.set(flareX + Math.sin(flareAge * 0.7) * 0.5 - flareAge * 0.22, 9.6 - 6.4 * Math.min(u, 1), -13);
    lit.uFlareColor.value.copy(FLARE_TINT).multiplyScalar(power);
    core.scale.setScalar(power > 0 ? 1 : 1e-4); // gizlenmez: ilk fişekte shader derlenip takılmasın
    core.position.copy(pos);
    core.material.color.copy(FLARE_TINT).multiplyScalar(14 * power);

    // Güneş/ay, fişek açılırken söner; ışık yön değiştirirken karanlık olduğundan sıçrama görünmez.
    const asFlare = sun === TIMES.night && power > 0.12; // gündüz fişek gölge atacak kadar parlak değil
    if (asFlare) {
      key.color.copy(FLARE_TINT);
      key.intensity = 1.5 * (power - 0.12) / (1 + ((flareX - focus.x) / 16) ** 2);
      v.copy(pos).sub(key.target.position).setLength(1);
    } else {
      key.color.set(sun.key);
      key.intensity = sun.power * air.sun * (sun === TIMES.night ? 1 - power / 0.12 : 1);
      v.copy(mood.uSunDir.value);
    }
    key.position.copy(key.target.position).addScaledVector(v, 15 + reach);
    const lift = skyUniforms.uLift.value.copy(FLARE_TINT).multiplyScalar(0.036 * power);
    lift.r += BOLT_TINT.r * 0.16 * bolt; lift.g += BOLT_TINT.g * 0.16 * bolt; lift.b += BOLT_TINT.b * 0.16 * bolt;
    scene.fog.color.setRGB(...sun.fog).multiplyScalar(air.light).add(lift);
    rainUniforms.uRainColor.value.copy(scene.fog.color).multiplyScalar(0.5);
    hemi.intensity = sun.hemi * air.light + 5 * bolt;
    scene.environmentIntensity = 1 + 0.5 * power + 2 * bolt;
  }

  /** Shader derlenmez, yalnızca uniform ve ortam haritası değişir; harita çekildiği için ekran karanlıkken çağır. */
  function setMood({ time: at = 'night', weather = 'rain' }) {
    sun = TIMES[at]; air = WEATHERS[weather];
    // Siste 25 m, diğer havalarda 40 m'deki silüet seçilir: yoğunluğun tavanı var
    density = weather === 'fog' ? 0.044 : Math.min(0.030, sun.density * air.density);
    setFog();
    const [sx, sy, sz, w] = sun.sun, len = Math.hypot(sx, sy, sz), [r, g, b] = sun.glow;
    Object.assign(mood.uSunDir.value, { x: sx / len, y: sy / len, z: sz / len, w });
    Object.assign(mood.uSunGlow.value, { x: r * air.sun, y: g * air.sun, z: b * air.sun });
    Object.assign(mood.uWet.value, { x: air.wet, y: air.rain ? 1 : 0 });
    skyUniforms.uGap.value.setRGB(...sun.gap).multiplyScalar(air.light);
    skyUniforms.uCloud.value.setRGB(...sun.cloud).multiplyScalar(air.light);
    scene.fog.color.setRGB(...sun.fog).multiplyScalar(air.light);
    fireShare = sun.fire;
    rainGeo.instanceCount = air.rain;
    rain.visible = air.rain > 0;
    rainUniforms.uWind.value = air.wind;
    bolt = 0; nextBolt = 4 + Math.random() * 6;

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

  function update(dt, t) {
    time = t;
    uTime.value = t % 3600;
    updateCamera(dt);
    sky.position.copy(camera.position);
    // Yağmur kutusu kameranın önünde, bakış yönünde durur
    camera.getWorldDirection(v);
    if (flying) focus.set(camera.position.x + v.x * 12, 0, camera.position.z + v.z * 12); else focus.set(x, 0, -6);
    reach = flying ? SHADOW + 8 * Math.round(Math.max(0, camera.position.y) / 8) : SHADOW;
    rainUniforms.uCenter.value.copy(camera.position).addScaledVector(v, rainUniforms.uSize.value.z / 2 + 1.5);

    // Şimşek: iki vuruşlu çakma
    if (air === WEATHERS.storm) {
      nextBolt -= dt;
      if (nextBolt < 0) {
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
    fire.position.set(fx / sum, 14, -60);
    fire.target.position.set(focus.x, 0, 0);
    fire.intensity = (0.03 + 0.03 * flicker) * fireShare;

    // Uzak patlamalar
    nextBlast -= dt;
    if (nextBlast < 0) {
      nextBlast = 3 + Math.random() * 9;
      blast = 0.35 + Math.random() * 0.65;
      skyUniforms.uBlast.value.set(focus.x + (Math.random() - 0.5) * 130, Math.random() * 6, 9 + Math.random() * 16, 0);
    }
    blast *= Math.exp(-dt * 5);
    skyUniforms.uBlast.value.w = blast * 0.55;

    // Gölge haritası teksele oturur, yürürken gölge kenarı titremez.
    const texel = 2 * reach / 1024, lens = key.shadow.camera;
    if (lens.right !== reach) { Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach, far: 53 + reach }); lens.updateProjectionMatrix(); }
    key.target.position.set(Math.round(focus.x / texel) * texel, 0.8, Math.round(focus.z / texel) * texel);
    updateLights(dt);
    updateFlare(dt, flicker);
    trauma = Math.max(0, trauma - dt * 1.5);
  }

  function render() {
    finalPass.uniforms.uFade.value = 1 - (1 - fade) * (1 - shut);
    basePos.copy(camera.position);
    baseQuat.copy(camera.quaternion);
    // Sarsıntı yalnızca çizim sırasında vardır; aimRay etkilenmez.
    const calm = reducedMotion.matches ? 0.2 : 1, s = trauma * trauma * calm;
    // El sallantısı kaydırma ve yatıştır, bakışı döndürmez: nişangâhın gösterdiği yer aimRay ile aynı kalır.
    camera.translateX(0.009 * hold * calm * (Math.sin(time * 1.15) + 0.5 * Math.sin(time * 2.7 + 1)));
    camera.translateY(0.007 * hold * calm * (Math.sin(time * 1.7 + 2) + 0.4 * Math.sin(time * 3.1)));
    camera.translateZ(0.045 * punch * calm);
    camera.rotateX(0.009 * punch * calm);
    camera.rotateZ(0.004 * hold * calm * Math.sin(time * 0.9));
    if (s > 0) {
      camera.position.x += 0.16 * s * Math.sin(time * 47);
      camera.position.y += 0.14 * s * Math.sin(time * 59 + 1);
      camera.rotateZ(0.022 * s * Math.sin(time * 41 + 2));
    }
    camera.updateMatrixWorld();
    if (scoped) {
      // İşaret, sarsılan görüntüde bile aimRay'in baktığı noktaya konur; gövde ondan ayrı kayar
      const fit = 0.5 / Math.min(camera.aspect, 1);
      v.set(0, 0, -25).applyQuaternion(baseQuat).add(basePos).project(camera);
      finalPass.uniforms.uMark.value.set(v.x * camera.aspect * fit, v.y * fit);
      finalPass.uniforms.uBodyAt.value.set(dragX * calm, (dragY + 0.02 * punch) * calm);
      finalPass.uniforms.uBodyLight.value = Math.min(1.2, sun.fog[1] * air.light / 0.105 + 0.25 * punch);
    }
    finalPass.uniforms.uInvViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();

    renderer.info.reset();
    renderer.setRenderTarget(target);
    if (!warmed) { renderer.compile(scene, camera); warmed = true; } // kadraj dışındakiler de baştan derlensin, yürürken takılmasın
    renderer.render(scene, camera);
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
    slot.light.position.set(pos.x, pos.y, pos.z + 0.35); // biraz öne: ateş edenin kameraya bakan yüzü de aydınlanır
    lit.uLightPos.value[i].copy(slot.light.position);
    slot.peak = intensity;
    slot.duration = Math.max(duration, 0.001);
    slot.age = 0;
    slot.light.intensity = intensity;
    lit.uLightColor.value[i].copy(slot.light.color).multiplyScalar(intensity);
  }

  /** Uzak patlama: ufku aydınlatır. */
  function horizon(atX, power) {
    nextBlast = 3 + Math.random() * 9;
    blast = power;
    // Patlama z=-130'da: yön korunur, kadrajın dışına taşmaz
    skyUniforms.uBlast.value.set(x + (atX - x) * 2.5, 5, 22, 0);
  }
  function flare(atX) { flareX = atX; flareAge = 0; }
  function shake(amount) { trauma = Math.min(1, trauma + amount); }
  /** 1 = tek M416 atışı. Yalnızca görüntü; nişanın sıçramasını oyun yapar. */
  function kick(amount) { punch = Math.min(3, punch + amount); }
  function setHurt(k) { finalPass.uniforms.uHurt.value = k; }
  function setSuppress(k) { finalPass.uniforms.uSuppress.value = clamp(k, 0, 1); }
  function setFade(k) { fade = k; }

  setMood({});
  drawOptic('iron');
  resize();
  return {
    /** Ekrandaki nişangâh ya da null; doluyken oyun askeri gizlemeli (hızlı dönüşte namlusu kadraja girer). */
    get scoped() { return scoped; },
    renderer, scene, camera, setView, update, render, resize, aimRay, setMood, flash, flare, horizon, shake, kick, setHurt, setSuppress, setFade,
  };
}
