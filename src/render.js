import * as THREE from 'three';
import { LIGHTS, brightShader, finalShader, noiseTexture, rainShader, skyShader } from './shaders.js';

const FOG = new THREE.Color(0.040, 0.050, 0.052);
const FLARE_TINT = new THREE.Color(1.0, 0.86, 0.66);
const MOON_TINT = new THREE.Color(0.60, 0.76, 0.92);
const MOON_POS = new THREE.Vector3(-9, 13, -13);
const FLARE_TIME = 12;
const FIRES = [-34, 47, 160]; // shaders.js'teki büyük yangınların x'i
const LOOK_Y = 2.0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const { damp, smoothstep } = THREE.MathUtils;

const v = new THREE.Vector3();
const basePos = new THREE.Vector3();
const baseQuat = new THREE.Quaternion();
const ndc = new THREE.Vector2();
const lanePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

export function createRender(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false; // birden çok geçiş var; sayaç kare başına render() içinde sıfırlanır

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG.clone(), 0, 1);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 400);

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
  const key = new THREE.DirectionalLight(MOON_TINT, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.03;
  key.shadow.bias = -0.0008;
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 11, bottom: -9, near: 1, far: 50 });
  const hemi = new THREE.HemisphereLight(0x93aab0, 0x2b241b, 1.5);
  hemi.position.set(0, 1, 1.1); // kameraya eğik: çuval ve tahtanın ön yüzü siyaha gömülmez
  const fire = new THREE.DirectionalLight(0xff8c48, 0);
  scene.add(key, key.target, hemi, fire, fire.target);

  // Gökyüzü
  const skyUniforms = {
    uTime, uNoise: { value: noiseTexture }, uFlicker: { value: 1 },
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
  scene.environment = pmrem.fromScene(envScene, 0, 1, 400).texture;
  pmrem.dispose();
  scene.add(sky);

  // Yağmur: tek draw call, hareket vertex shader'da.
  const RAIN = 1700;
  const rainGeo = new THREE.InstancedBufferGeometry();
  rainGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  rainGeo.setIndex([0, 1, 2, 0, 2, 3]);
  rainGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: RAIN * 4 }, Math.random), 4));
  rainGeo.instanceCount = RAIN;
  const rainUniforms = { ...lit, uCenter: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(30, 16, 1) } };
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
    uHurt: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), finalPass);
  quad.frustumCulled = false;
  quadScene.add(quad);

  let x = null, trauma = 0, time = 0;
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
    // Yatayda 15 m genişlik; dik ekranda asker küçülmesin diye 9 m'ye iner.
    const wide = smoothstep(aspect, 0.5, 1.5), width = 9 + 6 * wide;
    camera.aspect = aspect;
    camera.fov = 42 - 14 * wide;
    const height = width / aspect, dist = height / 2 / Math.tan(camera.fov * Math.PI / 360);
    // Uzun kadrajda asker alt üçte birde kalır.
    camera.position.y = 2.3 + (1 - wide) * 0.8;
    camera.position.z = dist;
    camera.rotation.set(Math.atan2(LOOK_Y + (1 - wide) * height * 0.14 - camera.position.y, dist), 0, 0);
    camera.updateProjectionMatrix();
    finalPass.uniforms.uAspect.value = aspect;
    rainUniforms.uSize.value.set(width * 2, height * 1.9, 1);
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

    // Ay, fişek açılırken söner; ışık yön değiştirirken karanlık olduğundan sıçrama görünmez.
    const asFlare = power > 0.12;
    if (asFlare) {
      key.color.copy(FLARE_TINT);
      key.intensity = 1.5 * (power - 0.12) / (1 + ((flareX - x) / 16) ** 2);
      v.copy(pos).sub(key.target.position).setLength(22);
    } else {
      key.color.copy(MOON_TINT);
      key.intensity = 1.7 * (1 - power / 0.12);
      v.copy(MOON_POS);
    }
    key.position.copy(key.target.position).add(v);
    scene.fog.color.copy(FOG);
    scene.fog.color.r += 0.034 * power;
    scene.fog.color.g += 0.032 * power;
    scene.fog.color.b += 0.026 * power;
    scene.environmentIntensity = 1 + 0.5 * power;
  }

  function update(dt, t, focusX) {
    time = t;
    uTime.value = t % 3600;
    x = x === null ? focusX : damp(x, focusX, 4, dt);
    camera.position.x = x;
    sky.position.copy(camera.position);
    rainUniforms.uCenter.value.set(x, camera.position.y + 1, 0);

    const flicker = 0.5 + 0.27 * Math.sin(t * 7.3) + 0.23 * Math.sin(t * 12.7 + Math.sin(t * 3.1) * 2);
    skyUniforms.uFlicker.value = scene.fog.far = 0.8 + 0.35 * flicker;
    scene.fog.near = uTime.value;
    let fx = 0, sum = 0;
    for (const at of FIRES) { const w = 1 / (1 + ((at - x) / 25) ** 4); fx += at * w; sum += w; }
    fire.position.set(fx / sum, 14, -60);
    fire.target.position.set(x, 0, 0);
    fire.intensity = 0.03 + 0.03 * flicker;

    // Uzak patlamalar
    nextBlast -= dt;
    if (nextBlast < 0) {
      nextBlast = 3 + Math.random() * 9;
      blast = 0.35 + Math.random() * 0.65;
      skyUniforms.uBlast.value.set(x + (Math.random() - 0.5) * 130, Math.random() * 6, 9 + Math.random() * 16, 0);
    }
    blast *= Math.exp(-dt * 5);
    skyUniforms.uBlast.value.w = blast * 0.55;

    // Gölge haritası teksele oturur, yürürken gölge kenarı titremez.
    const texel = 26 / 1024;
    key.target.position.set(Math.round(x / texel) * texel, 0.8, -1);
    updateLights(dt);
    updateFlare(dt, flicker);
    trauma = Math.max(0, trauma - dt * 1.5);
  }

  function render() {
    basePos.copy(camera.position);
    baseQuat.copy(camera.quaternion);
    // Sarsıntı yalnızca çizim sırasında vardır; toPlane ve nişan etkilenmez.
    const s = trauma * trauma * (reducedMotion.matches ? 0.2 : 1);
    if (s > 0) {
      camera.position.x += 0.35 * s * Math.sin(time * 47);
      camera.position.y += 0.30 * s * Math.sin(time * 59 + 1);
      camera.rotateZ(0.022 * s * Math.sin(time * 41 + 2));
    }
    camera.updateMatrixWorld();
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

  const raycaster = new THREE.Raycaster();
  function toPlane(clientX, clientY, out) {
    const r = canvas.getBoundingClientRect();
    ndc.set((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    // Ufkun üstüne bakan ışın bile düzlemi keser: kamera hep z>0'da ve -z'ye bakar.
    return raycaster.ray.intersectPlane(lanePlane, out) ?? out.set(x ?? 0, LOOK_Y, 0);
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
    // Patlama z=-130'da; şeritteki x'in arkasında görünsün diye kameradan uzatılır
    skyUniforms.uBlast.value.set(x + (atX - x) * (camera.position.z + 130) / camera.position.z, 5, 22, 0);
  }
  function flare(atX) { flareX = atX; flareAge = 0; }
  function shake(amount) { trauma = Math.min(1, trauma + amount); }
  function setHurt(k) { finalPass.uniforms.uHurt.value = k; }
  function setFade(k) { finalPass.uniforms.uFade.value = k; }

  resize();
  return { renderer, scene, camera, update, render, resize, toPlane, flash, flare, horizon, shake, setHurt, setFade };
}
