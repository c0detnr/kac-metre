import * as THREE from 'three';
import { CoverGrid, TrunkGrid } from './covergrid.js';

// Eriyen siperlerin çizimi. Siper başına tek InstancedMesh: hücreler, taşıyıcılar (dikme/demir),
// düşen parçalar ve dipteki moloz aynı çizimdedir; ekran dışındaki siper hiç çizilmez.
// Hücre kutu gibi görünmesin diye:
//  - köşeler, çevresindeki dolu hücrelerin ağırlık merkezine çekilir (komşular aynı köşeyi paylaşır, arada çatlak olmaz),
//  - kopan kenarlar parça gölgelendiricide malzemeye göre dişlenir,
//  - yüzey, hücreye değil ait olduğu kalasa/torbaya/bloğa göre şekillenir ve boyanır.

// Siper yerelinde kamera +z'dedir: +z yüzü ile oyuktan görünen iç yüzler çizilir, -z yüzü yalnızca gölge için vardır.
// `both` siperin çevresinde dolaşılır: iki yüz de çizilir.
const KIND = { wood: 0, sandbag: 1, concrete: 2, log: 3, metal: 4 };
const WOBBLE = { wood: '.007', sandbag: '.018', concrete: '.010', log: '.010', metal: '.004' };
const DEBRIS = 64, DEBRIS_COARSE = 14; // siper başına düşen parça + moloz
const SLUMP_STEP = 0.3; // torbanın bir satır çökme aralığı (sn)
const SLUMP_SPEED = 0.45; // çökerken inme hızı (m/sn)
const LEAKS = 5, LEAK_TIME = 2.6, LEAK_STEP = 0.09;
const GRAVITY = 9.8;
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const NOISE = /* glsl */`
float cvHash(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cvNoise(vec3 p){ p += 50.; vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(cvHash(i),cvHash(i+vec3(1,0,0)),f.x),mix(cvHash(i+vec3(0,1,0)),cvHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(cvHash(i+vec3(0,0,1)),cvHash(i+vec3(1,0,1)),f.x),mix(cvHash(i+vec3(0,1,1)),cvHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

const VERT_HEAD = /* glsl */`
attribute vec4 aRest;   // ilk yer (siper yereli), hasar 0..1
attribute vec4 aUnitC;  // kalas/torba/blok merkezi, tohum
attribute vec4 aUnitH;  // yarı boyutu, tür (0 hücre, 0.25 düşen hücre, 1 taşıyıcı, 2 moloz)
attribute vec4 aC0, aC1; // dört köşenin çekilme yönü
attribute vec4 aCell;  // hücre boyutu, levha yarı kalınlığı (siper başına tek değer; iki yüzlüde eksi)
varying vec3 vRest, vQ;
varying vec4 vInfo;     // hasar, kopma, tohum, tür
varying vec2 vInner;    // 1: hücreler arası yüz, z'nin levhadaki yeri (-1 karşı taraf)
${NOISE}
vec3 cvNormal;
vec3 coverVertex(vec3 pos, vec3 nor) {
  cvNormal = nor; vInner = vec2(0.);
  float seed = aUnitC.w, kind = aUnitH.w;
  if (kind > .5) {
    vec3 s = vec3(length(instanceMatrix[0]), length(instanceMatrix[1]), length(instanceMatrix[2]));
    vRest = aRest.xyz + pos * s;
    vQ = pos * 2.; vInfo = vec4(aRest.w, 0., seed, kind);
    if (kind > 1.5) {
      #if MAT == 1
        vec3 r = normalize(pos) * .5; // kum yığını: yuvarlak
        cvNormal = normalize(normalize(pos / max(s, .01)) * .55 + vec3(0., .8, 0.)) * s; // yığınlar birbirine karışsın diye yukarı yatırılır
        #ifdef COVER_DEPTH
          r *= .55; // gölge, tanecikli kenarın içinde kalsın
        #endif
        return r * (.7 + .6 * cvNoise(aRest.xyz * 9. + pos * 2.5));
      #else
        return pos * (.62 + .76 * vec3(cvHash(aRest.xyz * 31. + sign(pos)), cvHash(aRest.yzx * 37. + sign(pos)), cvHash(aRest.zxy * 41. + sign(pos))));
      #endif
    }
    #if MAT == 0 || MAT == 3
      vRest = vRest.yxz; // dikmede damar düşey
    #endif
    return pos;
  }
  vec3 rest = aRest.xyz + pos * aCell.xyz;
  vec3 q = clamp((rest - aUnitC.xyz) / aUnitH.xyz, -1., 1.), a = abs(q), w = q;
  vec2 k = pos.xy + .5;
  vec2 off = mix(mix(aC0.xy, aC0.zw, k.x), mix(aC1.xy, aC1.zw, k.x), k.y);
  float broken = length(off), outer = step(.985, dot(abs(nor), a));
  vInner = vec2(1. - outer, rest.z / aCell.w);
  if (aCell.w < 0. && dot(cameraPosition - modelMatrix[3].xyz, modelMatrix[2].xyz) > 0.) vInner.y = -vInner.y; // karşı taraf kameraya göre
  #if MAT == 1
    vec3 q2 = q*q, q4 = q2*q2;
    w.y *= (1. - .24*q4.x*q2.x) * (1. - .16*q4.z) * 1.2;
    w.x *= (1. - .10*q4.y) * (1. - .08*q4.z) * 1.09;
    w.z *= (1. - .24*q2.y) * (1. - .22*q4.x) * 1.04;
    w.y -= .12 * (1. - q2.x) * (.4 + .6*fract(seed*7.)); // ortası çöker
    w.y += .16 * q.x * (fract(seed*13.) - .5);
    vec3 nq = normalize(vec3(q.x*q4.x, q.y*q2.y*.9, q.z*q4.z*1.1) / aUnitH.xyz + 1e-4);
    cvNormal = normalize(mix(nor, nq, outer * .9));
  #elif MAT == 0
    w.yz *= 1. - .05 * smoothstep(.7, 1., a.zy) - .02;
    w.x *= 1. + (fract(seed*17.) - .5) * .05; // uçlar aynı hizada bitmez
    vec3 nq = normalize(vec3(q.x*pow(a.x,9.), q.y*pow(a.y,7.), q.z*pow(a.z,7.)) + nor * .35);
    cvNormal = normalize(mix(nor, nq, outer * .7));
  #elif MAT == 3
    // Yan yatmış kütük: kesit daireye yuvarlanır
    w.y = q.y * sqrt(1. - .5*q.z*q.z) * 1.04;
    w.z = q.z * sqrt(1. - .5*q.y*q.y) * 1.08;
    w.x *= 1. + (fract(seed*17.) - .5) * .09;
    vec3 nq = normalize(vec3(q.x*pow(a.x,30.)*.5, q.y / aUnitH.y, q.z / aUnitH.z) * vec3(20., 1., 1.) + 1e-4);
    cvNormal = normalize(mix(nor, nq, outer * step(abs(nor.x), .5)));
  #elif MAT == 4
    float wave = rest.x * 26.18; // 24 cm'lik oluklar
    w.x *= 1.03;
    cvNormal = normalize(nor + vec3(-cos(wave) * .55, 0., 0.) * nor.z);
  #else
    // Eski siperin kenarı düz değildir: köşe çizgileri yer yer kırık
    float edge = smoothstep(.8, 1., max(max(min(a.x,a.y), min(a.y,a.z)), min(a.x,a.z)));
    float worn = cvNoise(rest * 6. + seed * 9.);
    w -= sign(q) * edge * (.02 + .16 * worn * worn) * vec3(1., .8, 1.2);
    cvNormal = normalize(nor + q * edge * .8);
  #endif
  vec3 p = aUnitC.xyz + w * aUnitH.xyz;
  #if MAT == 0
    p.y += q.x * (fract(seed*29.) - .5) * .022;
    p.z += (fract(seed*53.) - .5) * .035;
  #endif
  #if MAT == 3
    p.y += q.x * (fract(seed*29.) - .5) * .02;
  #elif MAT == 4
    p.z += sin(wave) * .021 + broken * (cvNoise(rest*20.) - .3) * .07; // delik ağzı bükülür
  #endif
  vec3 wob = vec3(cvNoise(rest*8.+7.), cvNoise(rest*8.+31.), cvNoise(rest*8.+57.)) - .5;
  p += wob * vec3(WOBBLE) * (1. + 2.2*min(broken, 1.));
  // Tek hücrelik delik yuvarlak olsun: kenar ortaları köşelerden fazla açılır
  float mid = abs(step(.25, abs(pos.x)) - step(.25, abs(pos.y))) * (1. - smoothstep(.4, .8, broken));
  p.xy += off * aCell.xy * (.06 + .42 * cvNoise(rest * 13. + 3.) + .5 * mid);
  vRest = rest; vQ = q; vInfo = vec4(aRest.w, broken, seed, kind);
  return p - aRest.xyz;
}
`;

const FRAG_COMMON = /* glsl */`
${NOISE}
vec3 cvBump(vec3 n, vec3 view, float h) {
  vec3 dx = dFdx(view), dy = dFdy(view), r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
float cvHeight = 0., cvRough = .9;
`;
const FRAG_HEAD = `
varying vec3 vRest, vQ;
varying vec4 vInfo;
varying vec2 vInner;
${FRAG_COMMON}
vec3 cvGlow = vec3(0.);
`;

// Dişlenme, renk, pürüz ve kabartma yüksekliği (metre). fresh: taze kırık yüz.
const FRAG_COLOR = /* glsl */`
{
  float dmg = vInfo.x, br = vInfo.y, seed = vInfo.z, kind = vInfo.w;
  vec3 r = vRest + seed * 3.;
  vec3 aq = abs(vQ);
  float grime = cvNoise(vRest * 3.1 + 5.) * .6 + cvNoise(vRest * 11.) * .4;
  float inner = kind < .5 ? step(.5, vInner.x) : step(1.5, kind);
  // Sağlam iki hücrenin arasındaki yüz görünmemeli; patlama ışığında çizgi gibi parlıyordu.
  // Torbada çökme sırasında bu yüz açığa çıkar, orada yalnızca rengi yüzeye uyar.
  if (kind < .1 && inner > .5 && br < .02) {
    #if MAT == 1
      inner = 0.;
    #else
      discard;
    #endif
  }
  if (!gl_FrontFacing) inner = 1.;
  vec3 c;
  #if MAT == 0
    float teeth = cvNoise(vec3(r.x * 7., r.y * 60., r.z * 45.));
    if (br > .22 + 1.05 * teeth) discard;
    float grain = cvNoise(vec3(r.x * 4., r.y * 95., r.z * 95.)), wave = cvNoise(vec3(r.x * 2., r.y * 26., r.z * 26.));
    float fresh = max(inner, smoothstep(.12, .8, br + (teeth - .5) * .5));
    c = mix(vec3(.085,.066,.048), vec3(.19,.155,.115), wave * .65 + grain * .35) * (.55 + .85 * fract(seed * 43.));
    c *= .55 + .6 * grime;
    vec2 nail = vec2(abs(aq.x) - .9, vQ.y); // çivi ve pası
    if (kind < .5) c *= 1. - .6 * smoothstep(.09, .02, length(nail * vec2(5., 1.)) * .3);
    c = mix(c, mix(vec3(.30,.205,.115), vec3(.46,.34,.20), grain) * (.65 + .5 * wave), fresh * .8);
    float gap = kind < .5 ? smoothstep(.72, 1., aq.y) * (1. - inner) : 0.;
    c *= 1. - .75 * gap;
    c *= 1. - .5 * smoothstep(.62, .75, cvNoise(vec3(r.x * 5., r.y * 60., 3.)) * (.55 + .55 * dmg)); // çatlak
    cvHeight = (grain * .5 + wave) * .005 - gap * .012;
    cvRough = mix(.62, .95, fresh);
  #elif MAT == 1
    float tear = cvNoise(r * 26.) * .6 + cvNoise(r * 60.) * .4;
    if (br > .55 + .95 * tear) discard;
    if (kind > 1.5 && length(vQ.xz) > .45 + .75 * tear) discard; // kum yığınının kenarı tanecikli
    vec2 wv = abs(aq.z) > .93 ? vRest.xy : (aq.x > .93 ? vRest.zy : vRest.xz);
    float aa = 1. - smoothstep(.25, .9, max(length(fwidth(wv)), 1e-5) * 260. / 3.14);
    float weave = (sin(wv.x * 520.) * sin(wv.y * 520.)) * aa;
    float fold = cvNoise(vec3(r.x * 9., r.y * 24., r.z * 9.)), big = cvNoise(r * 6.);
    float sand = max(inner, smoothstep(.35, .95, br + (tear - .5) * .8));
    c = mix(vec3(.125,.112,.078), vec3(.215,.19,.135), big) * (.7 + .55 * fract(seed * 43.));
    c *= (.62 + .5 * grime) * (1. + .16 * weave);
    float seam = smoothstep(.05, .0, abs(vQ.y + .15)) * step(.9, aq.x);
    c *= 1. - .5 * seam;
    c *= 1. - .45 * smoothstep(.55, .75, tear * (.5 + .7 * dmg)); // mermi deliği lekeleri
    c = mix(c, vec3(.145,.11,.068) * (.6 + .35 * cvNoise(vRest * 90.) + .35 * big), sand * .85);
    if (kind < .5) c *= 1. - .6 * smoothstep(.75, 1.05, aq.y) * (1. - inner);
    cvHeight = fold * .012 + weave * .0008 + tear * .003 * sand;
    cvRough = .95;
  #elif MAT == 3
    float teeth = cvNoise(vec3(r.x * 9., r.y * 60., r.z * 45.));
    if (br > .22 + 1.05 * teeth) discard;
    float fresh = max(inner, smoothstep(.12, .8, br + (teeth - .5) * .5));
    float ang = kind < .5 ? atan(vQ.y, vQ.z) : r.y * 9.;
    float ridge = abs(cvNoise(vec3(r.x * 5., ang * 5., seed * 9.)) - .5) * 2., moss = cvNoise(vRest * 7. + seed * 5.);
    c = mix(vec3(.028,.022,.017), vec3(.115,.092,.07), smoothstep(.05, .6, ridge)) * (.65 + .6 * fract(seed * 43.));
    c = mix(c, vec3(.05,.058,.028), smoothstep(.55, .75, moss) * .6 * smoothstep(-.2, .7, vQ.y));
    vec3 pale = mix(vec3(.24,.165,.095), vec3(.38,.28,.17), teeth);
    float cut = kind < .5 ? step(.97, aq.x) * step(.5, 1. - vInner.x) : 0.; // kesik uç: halkalar
    pale *= mix(1., .55 + .35 * sin(length(vQ.yz) * 34. + cvNoise(vRest * 20.) * 3.), cut);
    c = mix(c, pale, max(fresh * .8, cut * .55));
    if (kind < .5) c *= 1. - .7 * smoothstep(.8, 1., aq.y) * (1. - inner);
    cvHeight = smoothstep(.0, .6, ridge) * .012 * (1. - fresh) + teeth * .005 * fresh;
    cvRough = mix(.8, .95, fresh);
  #elif MAT == 4
    float tear = cvNoise(r * 34.);
    if (kind < .5 && br > .36 + .5 * tear) discard;
    float rust = cvNoise(vec3(vRest.x * 9., vRest.y * 2.6, seed * 7.)) * .6 + cvNoise(vRest * 24.) * .4;
    float hole = smoothstep(.08, .42, br);
    c = mix(vec3(.085,.095,.09), vec3(.115,.05,.024), smoothstep(.42, .62, rust)) * (.7 + .5 * fract(seed * 43.));
    c *= .6 + .7 * grime;
    c = mix(c, vec3(.032,.027,.025), hole * .8);                             // barut yanığı
    c = mix(c, vec3(.30,.29,.27), smoothstep(.34, .46, br) * (.4 + .6 * tear)); // açılan çıplak metal
    cvHeight = rust * .003 + tear * .004 * hole;
    cvRough = mix(.42, .85, smoothstep(.4, .65, rust));
  #else
    float chip = cvNoise(r * 21.) * .55 + cvNoise(r * 38.) * .45;
    if (kind < .5 && br > .42 + 1.1 * chip) discard;
    float agg = cvNoise(vRest * 75.), pit = smoothstep(.7, .82, cvNoise(vRest * 38.));
    float fresh = max(inner, smoothstep(.2, .85, br + (chip - .5) * .9));
    c = mix(vec3(.075,.076,.071), vec3(.14,.138,.126), cvNoise(vRest * 5.) * .6 + chip * .4);
    float streak = cvNoise(vec3(vRest.x * 22., vRest.y * 1.6, vRest.z * 22.));
    c *= .55 + .65 * streak;
    float line = kind < .5 ? smoothstep(.012, .003, abs(fract(vRest.y / .36) - .5) * .36) * (1. - fresh) : 0.; // kalıp izi
    c *= 1. - .45 * line;
    c *= 1. - .4 * pit;
    c = mix(c, mix(vec3(.14,.136,.126), vec3(.245,.236,.22), agg) * (.7 + .5 * chip), fresh * .8);
    float ridge = abs(cvNoise(vRest * 8. + 9.) - .5) + abs(cvNoise(vRest * 24.) - .5) * .35;
    c *= 1. - .75 * smoothstep(.07, .0, ridge) * smoothstep(.05, .6, dmg + br * .5); // çatlak ağı
    cvHeight = agg * .0012 * (.3 + fresh) + chip * .009 * fresh - pit * .003 - line * .004;
    cvRough = mix(.68, .97, fresh);
    if (kind > .5 && kind < 1.5) { c = mix(vec3(.10,.045,.022), vec3(.17,.09,.05), agg); cvRough = .7; cvHeight = sin(vRest.y * 420.) * .001; }
  #endif
  if (!gl_FrontFacing) c *= .35; // oyuğun içi karanlık
  #ifdef USE_FOG
    // Delikten sızan karşının ışığı: tünelin iç yüzü uzağa doğru sis rengine açılır.
    if (kind < .5) cvGlow = fogColor * vInner.x * smoothstep(.02, .3, br) * mix(.02, .12, smoothstep(1., -1., vInner.y));
  #endif
  c *= .55 + .45 * smoothstep(-.05, .3, vRest.y); // çamura yakın dip ıslak ve koyu
  diffuseColor.rgb = c;
}
`;

const VERT_BEGIN = 'vec3 transformed = cvPos;';

function buildMaterials(material) {
  const defines = { MAT: KIND[material], WOBBLE: WOBBLE[material] };
  const main = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: material === 'metal' ? 0.35 : 0 });
  main.defines = { ...main.defines, ...defines };
  main.onBeforeCompile = (s) => {
    s.vertexShader = VERT_HEAD + s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 cvPos = coverVertex(position, normal); vec3 objectNormal = cvNormal;')
      .replace('#include <begin_vertex>', VERT_BEGIN);
    s.fragmentShader = FRAG_HEAD + s.fragmentShader
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cvRough;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cvGlow;')
      .replace('#include <normal_fragment_maps>', 'normal = cvBump(normal, -vViewPosition, cvHeight);');
  };
  main.customProgramCacheKey = () => `cover-${material}`;
  const depth = new THREE.MeshDepthMaterial();
  depth.defines = { ...depth.defines, ...defines, COVER_DEPTH: 1 };
  depth.onBeforeCompile = (s) => {
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', `vec3 cvPos = coverVertex(position, vec3(0., 0., 1.)); ${VERT_BEGIN}`);
  };
  depth.customProgramCacheKey = () => `cover-depth-${material}`;
  return { main, depth };
}

function buildTrunkMaterial() {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = `attribute vec2 aInfo; varying vec3 vRest; varying vec2 vInfo;\n${s.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vInfo = aInfo;');
    s.fragmentShader = `varying vec3 vRest; varying vec2 vInfo;\n${FRAG_COMMON}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */`
        float ang = atan(vRest.z, vRest.x);
        float ridge = abs(cvNoise(vec3(cos(ang) * 4., vRest.y * 2.2, sin(ang) * 4.) + vInfo.y) - .5) * 2.;
        float fibre = cvNoise(vec3(vRest.x * 60., vRest.y * 5., vRest.z * 60.));
        float cut = smoothstep(.12, .45, vInfo.x + (fibre - .5) * .35);
        diffuseColor.rgb = mix(vec3(.024,.02,.016), vec3(.10,.083,.066), smoothstep(.05, .55, ridge));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.2,.135,.075), vec3(.4,.295,.18), fibre), cut * .85) * (gl_FrontFacing ? 1. : .4);
        cvHeight = smoothstep(0., .6, ridge) * .014 * (1. - cut) + fibre * .006 * cut;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .85;')
      .replace('#include <normal_fragment_maps>', 'normal = cvBump(normal, -vViewPosition, cvHeight);');
  };
  m.customProgramCacheKey = () => 'cover-trunk';
  return m;
}

/** Her hücrenin ait olduğu kalas/torba/blok: [cx, cy, cz, tohum, hx, hy, hz] (siper yereli). */
function buildUnits(cover) {
  const { grid: g, material, w, h, coarse } = cover, dz = g.cd;
  const bw = coarse ? 2 : 4, bh = coarse ? 1 : 2; // torba boyu, hücre
  const units = new Float32Array(g.total * 7);
  const put = (ix, iy, iz, x0, x1, y0, y1, z0, z1, seed) => units.set([
    (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, seed, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2,
  ], g.index(ix, iy, iz) * 7);
  const zt = (g.nz * dz) / 2;
  for (let iz = 0; iz < g.nz; iz++) {
    if (material === 'sandbag') {
      // Tuğla örgüsü: her sırada yarım torba kayar; önde bir, arkada bir sıra torba
      for (let iy = 0; iy < g.ny; iy++) {
        const row = Math.floor(iy / bh), front = iz === g.nz - 1, ry0 = row * bh, ry1 = Math.min(g.ny, ry0 + bh);
        const shift = (row % 2 === 1) === front ? bw / 2 : 0, z0 = front ? zt - Math.min(dz, zt * 2) : -zt, z1 = front ? zt : zt - dz;
        for (let ix = 0; ix < g.nx; ix++) {
          let x0 = Math.floor((ix + shift) / bw) * bw - shift, x1 = x0 + bw;
          // Kenarda kalan tek hücrelik artığı komşu torbaya kat
          if (Math.min(g.nx, x1) - Math.max(0, x0) < 2 && !coarse) { if (x0 <= 0) x1 += bw; else x0 -= bw; }
          else if (!coarse && x1 < g.nx && g.nx - x1 < 2) x1 = g.nx;
          else if (!coarse && x0 > 0 && x0 < 2) x0 = 0;
          x0 = Math.max(0, x0); x1 = Math.min(g.nx, x1);
          put(ix, iy, iz, x0 * g.cw - w / 2, x1 * g.cw - w / 2, ry0 * g.ch, ry1 * g.ch, z0, z1, hash(cover.seed + row * 17 + x0 * 5 + (front ? 101 : 0)));
        }
      }
    } else if (material === 'log') {
      // Üst üste devrik kütükler; derinliğin tamamı tek kütük
      for (let iy = 0; iy < g.ny; iy++) {
        const row = Math.floor(iy / bh);
        for (let ix = 0; ix < g.nx; ix++) put(ix, iy, iz, -w / 2, w / 2, row * bh * g.ch, Math.min(g.ny, (row + 1) * bh) * g.ch, -zt, zt, hash(cover.seed + row * 13));
      }
    } else if (material === 'metal') {
      for (let iy = 0; iy < g.ny; iy++) for (let ix = 0; ix < g.nx; ix++) {
        const a = ix < g.nx / 2 ? 0 : Math.ceil(g.nx / 2), b = ix < g.nx / 2 ? Math.ceil(g.nx / 2) : g.nx; // iki sac levha
        put(ix, iy, iz, a * g.cw - w / 2, b * g.cw - w / 2, 0, h, -zt, zt, hash(cover.seed + a));
      }
    } else if (material === 'wood') {
      // Boydan boya kalaslar, 1-2 hücre yüksekliğinde; her katmanda ayrı dizilim
      for (let iy = 0; iy < g.ny;) {
        const n = Math.min(g.ny - iy, !coarse && hash(cover.seed + iz * 31 + iy * 7) < 0.6 ? 2 : 1), seed = hash(cover.seed + iz * 53 + iy * 3);
        const cut = !coarse && g.nx > 6 && hash(seed * 91) < 0.4 ? 3 + Math.floor(hash(seed * 57) * (g.nx - 6)) : g.nx; // bazısı iki parça
        for (let k = iy; k < iy + n; k++) for (let ix = 0; ix < g.nx; ix++) {
          const a = ix < cut ? 0 : cut, b = ix < cut ? Math.min(cut, g.nx) : g.nx;
          put(ix, k, iz, a * g.cw - w / 2, b * g.cw - w / 2, iy * g.ch, (iy + n) * g.ch, -zt + iz * dz, -zt + (iz + 1) * dz, hash(seed * 71 + a));
        }
        iy += n;
      }
    } else for (let iy = 0; iy < g.ny; iy++) for (let ix = 0; ix < g.nx; ix++)
      put(ix, iy, iz, -w / 2, w / 2, 0, h, -zt, zt, hash(cover.seed));
  }
  return units;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _chunk = new THREE.Vector3();
const HIDDEN_CORNERS = new Float32Array(8);

export function createCovers(scene, { onChunk, onTopple } = {}) {
  const list = [];
  const shared = {};
  let nextSeed = 1;

  function add({ x, y, z = 0, w, h, material, coarse = false, rot = 0, both = false, seed, random }) {
    if (material === 'trunk') return addTrunk({ x, y, z, w, h, coarse });
    const grid = new CoverGrid({ x, y, z, w, h, material, coarse, rot, random }), debris = coarse ? DEBRIS_COARSE : DEBRIS;
    const mats = shared[material] ??= buildMaterials(material);
    const cap = grid.total + debris + 4;
    const geo = coarse ? new THREE.BoxGeometry(1, 1, 1) : new THREE.BoxGeometry(1, 1, 1, 2, 2, 1);
    geo.deleteAttribute('uv');
    const attr = (name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    };
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array([grid.cw, grid.ch, grid.cd, grid.depth / (both ? -2 : 2)]), 4, false, 1e6));
    const cover = {
      x, y, z, w, h, rot, both, material, coarse, grid, seed: seed ?? nextSeed++ * 7.3,
      attrs: [attr('aRest'), attr('aUnitC'), attr('aUnitH'), attr('aC0'), attr('aC1')],
      sag: new Float32Array(grid.total), // çöken hücrenin görünen yüksekliği hedefin ne kadar üstünde
      corners: new Float32Array((grid.nx + 1) * (grid.ny + 1) * grid.nz * 2),
      debris: Array.from({ length: debris }, () => ({ on: false, still: false, src: -1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: new THREE.Vector3(), floor: 0, tone: 0, grow: 1 })),
      debrisNext: 0, dirty: true, moving: false, slumpTimer: 0,
      leaks: Array.from({ length: coarse ? 0 : LEAKS }, () => ({ x: 0, y: 0, life: 0, timer: 0 })), leakNext: 0,
    };
    cover.units = buildUnits(cover);
    const mesh = cover.mesh = new THREE.InstancedMesh(geo, mats.main, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.customDepthMaterial = mats.depth;
    mesh.castShadow = !coarse; // uzak siper gölge geçişine girmez
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    mesh.rotation.y = rot;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, 0), Math.hypot(w, h) / 2 + 1.2);
    scene.add(mesh);
    list.push(cover);
    rebuild(cover);
    return cover;
  }

  function computeCorners(c) {
    const g = c.grid, { nx, ny, nz } = g, out = c.corners;
    let o = 0;
    for (let iz = 0; iz < nz; iz++) for (let cy = 0; cy <= ny; cy++) for (let cx = 0; cx <= nx; cx++, o += 2) {
      // Izgara dışı, içerideki komşunun aynasıdır: sağlam siperin dış kenarı aşınmış sayılmaz.
      const l = Math.max(0, cx - 1), r = Math.min(nx - 1, cx), d = Math.max(0, cy - 1), u = Math.min(ny - 1, cy);
      const ld = g.solid(l, d, iz), rd = g.solid(r, d, iz), lu = g.solid(l, u, iz), ru = g.solid(r, u, iz);
      const n = ld + rd + lu + ru;
      out[o] = n ? (rd + ru - ld - lu) / n : 0;
      out[o + 1] = n ? (lu + ru - ld - rd) / n : 0;
    }
  }

  function rebuild(c) {
    const g = c.grid, { nx, ny, nz } = g, dz = g.cd, zt = (nz * dz) / 2, co = c.corners;
    const [rest, uc, uh, c0, c1] = c.attrs.map((a) => a.array);
    const mat = c.mesh.instanceMatrix.array;
    let n = 0;
    computeCorners(c);
    const row = (nx + 1) * 2, lay = row * (ny + 1);
    const broken = (o) => co[o] || co[o + 1] || co[o + 2] || co[o + 3] || co[o + row] || co[o + row + 1] || co[o + row + 2] || co[o + row + 3];

    const instance = (kind, rx, ry, rz, damage, seed) => {
      _m.toArray(mat, n * 16);
      const k = n * 4;
      rest[k] = rx; rest[k + 1] = ry; rest[k + 2] = rz; rest[k + 3] = damage;
      uc[k + 3] = seed; uh[k + 3] = kind;
      c0.set(HIDDEN_CORNERS.subarray(0, 4), k); c1.set(HIDDEN_CORNERS.subarray(4), k);
      return n++;
    };
    const cell = (i, damage, kind) => {
      const s = g.src[i], ix = s % nx, iy = Math.floor(s / nx) % ny, iz = Math.floor(s / (nx * ny)), u = s * 7, U = c.units;
      const at = instance(kind, (ix + 0.5) * g.cw - c.w / 2, (iy + 0.5) * g.ch, (iz + 0.5) * dz - zt, damage, U[u + 3]) * 4;
      uc[at] = U[u]; uc[at + 1] = U[u + 1]; uc[at + 2] = U[u + 2];
      uh[at] = U[u + 4]; uh[at + 1] = U[u + 5]; uh[at + 2] = U[u + 6];
      return at;
    };

    for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const i = g.index(ix, iy, iz);
      if (g.hp[i] <= 0) continue;
      const o = iz * lay + iy * row + ix * 2;
      // Önü ve çevresi kapalı hücre görünmez; öndeki kırıksa arkası da çizilir. İki yüzlüde arkası da kapalı olmalı.
      const covered = iz < nz - 1 && (!c.both || (iz > 0 && g.solid(ix, iy, iz - 1) && !broken(o - lay))) && g.solid(ix, iy, iz + 1) && !broken(o + lay)
        && g.solid(ix, iy + 1, iz) && (iy === 0 || g.solid(ix, iy - 1, iz)) && g.solid(ix - 1, iy, iz) && g.solid(ix + 1, iy, iz) && !c.sag[i];
      if (covered) continue;
      _m.makeTranslation((ix + 0.5) * g.cw - c.w / 2, (iy + 0.5) * g.ch + c.sag[i], (iz + 0.5) * dz - zt);
      const at = cell(i, 1 - g.hp[i] / g.hp0[i], 0);
      for (let k = 0; k < 4; k++) { c0[at + k] = co[o + k]; c1[at + k] = co[o + row + k]; }
    }

    // Taşıyıcılar: üst parçaları neyin tuttuğu delikten görünsün. Tutacak bir şey kalmayınca kısalır.
    if (c.material !== 'sandbag') {
      const wood = c.material !== 'concrete', stick = wood ? 1 : 3; // beton erirken demir üstten çıkar
      for (const px of [Math.floor(nx * 0.2), Math.floor(nx * 0.75)]) {
        let top = wood ? 1 : 2;
        for (let iy = 0; iy < ny; iy++) for (let k = Math.max(0, px - 2); k <= Math.min(nx - 1, px + 2); k++) if (g.cols[iy * nx + k]) top = Math.max(top, iy + stick);
        const x = (px + 0.5) * g.cw - c.w / 2, h = Math.min(ny, top) * g.ch - (wood ? 0.03 : 0.05), tone = hash(c.seed + px);
        _e.set(0, wood ? 0 : tone, (tone - 0.5) * (wood ? 0.03 : 0.05));
        _p.set(x, h / 2, wood ? zt + 0.035 : 0); _s.set(wood ? 0.1 : 0.02, h, wood ? 0.06 : 0.02);
        _m.compose(_p, _q.setFromEuler(_e), _s);
        instance(1, x, h / 2, tone, 0, tone);
      }
    }

    for (const d of c.debris) {
      if (!d.on) continue;
      _e.set(d.r.x, d.r.y, d.r.z);
      if (d.src >= 0) { _s.setScalar(1); _m.compose(d.p, _q.setFromEuler(_e), _s); cell(d.src, 0.6, 0.25); }
      else { _s.copy(d.s).multiplyScalar(d.grow); _m.compose(d.p, _q.setFromEuler(_e), _s); instance(2, d.tone * 9, d.tone * 5 + 0.3, d.tone, 0.5, d.tone); }
    }

    c.mesh.count = n;
    for (const a of [c.mesh.instanceMatrix, ...c.attrs]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    c.dirty = false;
  }

  // Kopan hücre dibe parça olarak düşer. whole: hücre kendi şekliyle düşer.
  function drop(c, i, whole, blast) {
    const g = c.grid, { nx, ny } = g, d = c.debris[c.debrisNext];
    if (d.on && !whole && Math.random() < 0.6) return; // havuz dolduysa moloz yavaş yenilenir
    c.debrisNext = (c.debrisNext + 1) % c.debris.length;
    const ix = i % nx, iy = Math.floor(i / nx) % ny, iz = Math.floor(i / (nx * ny)), dz = g.cd;
    d.on = true; d.still = false; d.src = whole ? i : -1; d.tone = Math.random();
    d.p.set((ix + 0.5) * g.cw - c.w / 2, (iy + 0.5) * g.ch, (iz + 0.5 - g.nz / 2) * dz);
    d.v.set((Math.random() - 0.5) * (whole ? 0.7 : 1.6), Math.random() * (whole ? 0.2 : 1.2), (Math.random() - (c.both ? 0.5 : 0.3)) * (whole ? 0.8 : 1.5));
    if (c.material === 'sandbag') { d.v.x *= 0.6; d.v.z *= 0.6; }
    if (blast) { d.v.x *= 5; d.v.y += Math.random() * 4; d.v.z *= 3; }
    d.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(whole ? 3 : 10);
    d.r.set(0, 0, 0);
    const r = 0.7 + Math.random() * 0.7;
    if (c.material === 'metal') d.s.set(0.05 * r, 0.006, 0.04 * r);
    else if (c.material === 'wood' || c.material === 'log') d.s.set(0.16 * r + Math.random() * 0.16, 0.025 * r, 0.035 * r);
    else if (c.material === 'sandbag') d.s.set(0.5 * r, 0.13 * r, 0.42 * r);
    else d.s.set(0.1 * r, 0.075 * r, 0.09 * r);
    if (blast && c.material === 'sandbag') d.s.multiplyScalar(0.4);
    d.floor = whole ? 0.05 : d.s.y * (c.material === 'sandbag' ? Math.random() * 0.25 : 0.3);
    d.grow = c.material === 'sandbag' && !whole ? 0.12 : 1; // kum düşerken topak, yere varınca yayılır
    c.moving = true;
  }

  function stepDebris(c, dt) {
    let moving = false;
    for (const d of c.debris) {
      if (!d.on) continue;
      if (d.still) {
        if (d.grow < 1) { d.grow = Math.min(1, d.grow + dt * 1.6); moving = true; }
        continue;
      }
      d.v.y -= GRAVITY * dt;
      d.p.addScaledVector(d.v, dt);
      d.r.addScaledVector(d.w, dt);
      if (d.p.y < d.floor && d.v.y < 0) {
        d.p.y = d.floor;
        if (d.v.y < -1.2) { d.v.y *= -0.18; d.v.x *= 0.5; d.v.z *= 0.5; d.w.multiplyScalar(0.4); }
        else {
          d.still = true;
          if (c.material !== 'concrete') { d.r.x = 0; d.r.z = 0; } // tahta ve kum yatık durur
        }
      }
      moving = true;
    }
    c.moving = moving;
  }

  // ---- Ağaç gövdesi: tek geometri, kırılınca kütük ve devrilen üst parça aynı tamponu paylaşır ----
  const RADIAL = 10, trunkMat = shared.trunk = buildTrunkMaterial();
  function addTrunk({ x, y, z, w, h, coarse }) {
    const grid = new TrunkGrid({ x, y, z, w, h }), seed = nextSeed++ * 7.3, rows = grid.n + 1, ring = RADIAL + 1;
    const twigs = coarse ? 4 : 7, TV = 8, verts = rows * ring + twigs * TV; // çıplak dal: dört köşeli, uca sivrilen
    const pos = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const nor = new THREE.BufferAttribute(new Float32Array(verts * 3), 3), info = new THREE.BufferAttribute(new Float32Array(verts * 2), 2).setUsage(THREE.DynamicDrawUsage);
    const index = [];
    for (let j = 0; j < grid.n; j++) for (let i = 0; i < RADIAL; i++) { const a = j * ring + i, b = a + ring; index.push(a, b, a + 1, b, b + 1, a + 1); }
    for (let k = 0; k < twigs; k++) {
      const f = 0.5 + (0.5 * (k + 0.5)) / twigs, a = hash(seed + k * 3) * 6.28, len = (0.35 + 0.75 * hash(seed + k * 5)) * (1.25 - f) * h * 0.4;
      const base = rows * ring + k * TV, by = f * h * 0.98, rr = grid.radius(by) * 0.32, tip = new THREE.Vector3(Math.cos(a) * len, len * (0.5 + 0.6 * hash(seed + k)), Math.sin(a) * len);
      for (let i = 0; i < 8; i++) {
        const c = (i % 4) * Math.PI / 2, q = i < 4 ? rr : 0.006, u = i < 4 ? 0 : 1;
        pos.setXYZ(base + i, -Math.sin(a) * Math.cos(c) * q + tip.x * u, by + Math.sin(c) * q + tip.y * u, Math.cos(a) * Math.cos(c) * q + tip.z * u);
        nor.setXYZ(base + i, -Math.sin(a) * Math.cos(c), Math.sin(c), Math.cos(a) * Math.cos(c));
      }
      for (let i = 0; i < 4; i++) { const p = base + i, n = base + (i + 1) % 4; index.push(p, n, p + 4, n, n + 4, p + 4); }
    }
    const part = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('aInfo', info); g.setIndex(index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, 0), h * 0.75);
      const m = new THREE.Mesh(g, trunkMat);
      m.castShadow = !coarse; m.receiveShadow = true;
      return m;
    };
    const mesh = new THREE.Group(), stump = part(), top = part();
    top.visible = false;
    mesh.position.set(x, y, z);
    mesh.add(stump, top);
    scene.add(mesh);
    const cover = { x, y, z, w, h, rot: 0, material: 'trunk', coarse, grid, seed, mesh, stump, top, pos, nor, info, dirty: true, dir: new THREE.Vector3(0, 0, -1), axis: new THREE.Vector3(1, 0, 0), angle: 0, spin: 0, rest: 0, falling: false };
    list.push(cover);
    rebuildTrunk(cover);
    return cover;
  }

  function rebuildTrunk(c) {
    const g = c.grid, ring = RADIAL + 1, seg = c.h / g.n;
    for (let j = 0; j <= g.n; j++) {
      const ly = j * seg, base = g.radius(ly), hurt = 1 - Math.min(g.hp[Math.min(g.n - 1, j)], g.hp[Math.max(0, j - 1)]);
      // Kırık yerde iki uç da kıymık kıymık sivrilir
      const splinter = g.broken >= 0 && (j === g.broken || j === g.broken + 1);
      for (let i = 0; i <= RADIAL; i++) {
        const a = ((i % RADIAL) / RADIAL) * Math.PI * 2, n = hash(c.seed + (i % RADIAL) * 7 + j * 31), k = j * ring + i;
        const flare = 1 + 0.5 * Math.max(0, 1 - ly / 0.35) ** 2 * (0.6 + 0.8 * hash(c.seed + (i % RADIAL)));
        const r = splinter ? base * (0.3 + 0.7 * n) : base * flare * (0.92 + 0.16 * n - hurt * 0.35 * n);
        c.pos.setXYZ(k, Math.cos(a) * r, ly + (splinter ? (n - 0.5) * 0.3 : 0), Math.sin(a) * r);
        c.nor.setXYZ(k, Math.cos(a), 0, Math.sin(a));
        c.info.setXY(k, splinter ? 1 : hurt, c.seed);
      }
    }
    c.pos.needsUpdate = c.nor.needsUpdate = c.info.needsUpdate = true;
    if (g.broken >= 0) {
      const cut = (g.broken + 1) * RADIAL * 6;
      c.stump.geometry.setDrawRange(0, cut);
      c.top.geometry.setDrawRange(cut, Infinity);
      c.top.visible = true;
    }
    c.dirty = false;
  }

  function breakTrunk(c, point) {
    const g = c.grid, length = c.h - g.standing;
    // Patlamada merkezden uzağa, mermide merminin gidişine doğru; hep biraz yana kaçar.
    const dx = c.x - point.x, dz = c.z - point.z;
    if (Math.hypot(dx, dz) > c.w) c.dir.set(dx, 0, dz);
    c.dir.y = 0; c.dir.normalize();
    const { x, z } = c.dir, side = (Math.random() - 0.5) * 1.4;
    c.dir.x -= z * side; c.dir.z += x * side; c.dir.normalize();
    c.axis.set(c.dir.z, 0, -c.dir.x);
    c.falling = true; c.spin = 0.25; c.angle = 0;
    c.rest = Math.acos(Math.max(-1, -g.standing / Math.max(length, 0.01))); // ucu yere değen açı, kökü kütüğe yaslı
  }

  function stepTrunk(c, dt) {
    const g = c.grid, length = c.h - g.standing;
    c.spin += (1.5 * GRAVITY / Math.max(1, length)) * Math.sin(Math.max(0.05, c.angle)) * dt;
    c.angle += c.spin * dt;
    if (c.angle >= c.rest) { c.angle = c.rest; c.falling = false; }
    // Kırık noktanın çevresinde dön
    c.top.quaternion.setFromAxisAngle(c.axis, c.angle);
    c.top.position.set(0, -g.standing, 0).applyQuaternion(c.top.quaternion).y += g.standing;
    if (c.falling) return;
    for (let k = 1; k <= 3; k++) {
      _chunk.set(c.x + c.dir.x * length * k / 3.2, c.y + 0.1, c.z + c.dir.z * length * k / 3.2);
      onChunk?.(_chunk, 'wood', 6);
    }
    onTopple?.(c, c.x, c.z, c.dir.x, c.dir.z, length);
  }

  function raycast(from, to) {
    let best = null, t = Infinity;
    for (const c of list) {
      const k = c.grid.raycast(from, to);
      if (k >= 0 && k < t) { t = k; best = c; }
    }
    if (best?.material === 'trunk') best.dir.subVectors(to, from); // devrilme yönü
    return best && { cover: best, point: new THREE.Vector3().lerpVectors(from, to, t), t };
  }

  function damage(point, radius, power) {
    for (const c of list) {
      const g = c.grid, blast = radius > 0.5, { cos = 1, sin = 0 } = g, dx = point.x - c.x, dz = point.z - c.z;
      const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos; // siperin yereli; ağaç dönmez
      // Küre levhayı bir dairede keser; düzlemden uzaklaştıkça hem yarıçap hem güç düşer.
      const off = Math.max(0, Math.abs(lz) - (g.depth ?? c.w) / 2 - 0.02) / radius;
      if (off >= 1 || Math.abs(lx) > c.w / 2 + radius + 0.5) continue;
      if (!g.damage(c.x + lx, point.y, radius * Math.sqrt(1 - off * off), power * (1 - off * off))) continue;
      c.dirty = true;
      if (c.material === 'trunk') {
        if (!blast) onChunk?.(_chunk.copy(point), 'wood', 3);
        if (g.broken >= 0 && !c.top.visible && !c.falling) breakTrunk(c, point);
        continue;
      }
      const soft = c.material !== 'sandbag' && c.material !== 'metal';
      for (const i of g.removed) if (Math.random() < 0.55) drop(c, g.src[i], soft && g.removed.length < 12 && Math.random() < 0.15, blast);
      for (const i of g.fallen) drop(c, i, true, blast);
      const x = THREE.MathUtils.clamp(lx, -c.w / 2, c.w / 2), y = THREE.MathUtils.clamp(point.y, c.y, c.y + c.h);
      if (c.leaks.length && c.material === 'sandbag') {
        const l = c.leaks[c.leakNext];
        c.leakNext = (c.leakNext + 1) % LEAKS;
        l.x = x; l.y = y; l.life = LEAK_TIME; l.timer = 0;
      }
      const lost = g.removed.length + g.fallen.length;
      if (lost) onChunk?.(_chunk.set(c.x + x * cos, y, c.z - x * sin), c.material, lost);
    }
  }

  function update(dt) {
    for (const c of list) {
      if (c.material === 'trunk') {
        if (c.dirty) rebuildTrunk(c);
        if (c.falling) stepTrunk(c, dt);
        continue;
      }
      if (c.moving) { stepDebris(c, dt); c.dirty = true; }
      if (c.material === 'sandbag' && c.grid.count < c.grid.total) {
        let sagging = false;
        for (let i = 0; i < c.sag.length; i++) if (c.sag[i] > 0) { c.sag[i] = Math.max(0, c.sag[i] - SLUMP_SPEED * dt); sagging = true; }
        if (sagging) c.dirty = true;
        c.slumpTimer += dt;
        if (c.slumpTimer > SLUMP_STEP) {
          c.slumpTimer = 0;
          const up = c.grid.nx;
          if (c.grid.slump((j) => { c.sag[j] = c.sag[j + up] + c.grid.ch; c.sag[j + up] = 0; })) c.dirty = true;
        }
        for (const l of c.leaks) {
          if (l.life <= 0) continue;
          l.life -= dt; l.timer -= dt;
          if (l.timer > 0) continue;
          l.timer = LEAK_STEP * (1 + LEAK_TIME - l.life);
          // Bize bakan yüzden, iki yüzlüde ikisinden de akar. fx kumu hep dünya +z'sine savurur: ters bakan yüzde levhaya girmesin.
          const { cos, sin, depth } = c.grid, side = c.both && Math.random() < 0.5 ? -1 : 1;
          const lz = side * (depth / 2 + 0.05 + 0.12 * Math.max(0, -side * cos));
          _chunk.set(c.x + l.x * cos + lz * sin, l.y, c.z - l.x * sin + lz * cos);
          onChunk?.(_chunk, 'sandbag', 1);
        }
      }
      if (c.dirty) rebuild(c);
    }
  }

  function dispose(c) {
    scene.remove(c.mesh);
    if (c.material === 'trunk') { c.stump.geometry.dispose(); c.top.geometry.dispose(); } else { c.mesh.geometry.dispose(); c.mesh.dispose(); }
  }
  function remove(cover) {
    const i = list.indexOf(cover);
    if (i >= 0) { list.splice(i, 1); dispose(cover); }
  }
  function clear() {
    list.forEach(dispose);
    list.length = 0;
  }

  return { list, add, raycast, damage, remove, update, clear, integrity: (cover) => cover.grid.integrity() };
}
