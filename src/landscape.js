import * as THREE from 'three';
import { cell, DECK, geography, HALF, key, SIZE } from './geography.js';
import { boxDistance } from './cityplan.js';
import { buildScenery, createPalette } from './scenery.js';
import { mood } from './shaders.js';
import { wreckPlan } from './wreckage.js';

const N = SIZE + 1, STRIDE = N + 2, WATER = -.42, BUILT = 44;
const square = x => x*x;
const distance = (t,x,z) => Math.hypot(Math.max(0, Math.abs(t.x-x)-HALF), Math.max(0, Math.abs(t.z-z)-HALF));

// Kaba ağ da dış kenardaki her köşeyi kullanır. Ayrıntı düzeyleri farklıyken yarık kalmaz.
function triangles(step) {
  const indices = [];
  for (let j=0;j<SIZE;j+=step) for (let i=0;i<SIZE;i+=step) {
    const a=j*N+i, b=a+step, c=a+N*step, d=c+step;
    if (step===1 || (i && j && i+step<SIZE && j+step<SIZE)) {
      indices.push(a,d,b,a,c,d); continue;
    }
    const mid=(a+d)/2;
    const fan=(start,end,stride)=> {
      for(let p=start;p!==end;p+=stride) indices.push(mid,p,p+stride);
    };
    fan(a,c,i===0?N:step*N); fan(c,d,j+step===SIZE?1:step);
    fan(d,b,i+step===SIZE?-N:-step*N); fan(b,a,j===0?-1:-step);
  }
  return new THREE.Uint16BufferAttribute(indices,1);
}
const nearIndex = triangles(1), farIndex = triangles(2);

// Bir metre aralıklı ortak köşeler. Dıştaki fazladan sıra iki yanda da aynı normali verir.
export function terrain(plan, holes = []) {
  const scars = [...plan.wreckage?.scars ?? [], ...holes];
  const x0 = plan.x-HALF, z0 = plan.z-HALF, street = plan.paving && new Float32Array(N*N*4);
  const heights = new Float32Array(STRIDE*STRIDE), paint = new Float32Array(N*N*3);
  const positions = new Float32Array(N*N*3), normals = new Float32Array(N*N*3);
  for (let j=-1; j<=N; j++) for (let i=-1; i<=N; i++) {
    const x = x0+i, z = z0+j, s = plan.surface(x,z);
    let y = s.h;
    if (s.pad < .05 && s.shore > 6) {
      for (const h of scars) {
        const d = (square(x-h.x)+square(z-h.z))/square(h.r);
        if (d < 1) y = Math.max(s.h-.85,y-.26*h.r*square(1-d));
      }
    }
    heights[(j+1)*STRIDE+i+1] = y;
    if (i<0 || i>=N || j<0 || j>=N) continue;
    const a = j*N+i;
    positions[a*3] = i-HALF; positions[a*3+1] = y; positions[a*3+2] = j-HALF;
    paint[a*3] = Math.min(1, s.pad*.32 + s.cut*.7 + (s.town ?? 0)*.3 + s.dirt*.55); // toz .5'i geçince asfalt toprak yola döner
    paint[a*3+1] = Math.min(1, Math.max(0,(s.road+4)/8,(s.h-y)*2.6)); // çukurda asfaltın altındaki toprak görünür
    paint[a*3+2] = s.bank;
    street?.set(plan.paving(x,z), a*4);
  }
  for (let j=0; j<N; j++) for (let i=0; i<N; i++) {
    const p = (j+1)*STRIDE+i+1, n = (j*N+i)*3;
    const dx = heights[p-1]-heights[p+1], dz = heights[p-STRIDE]-heights[p+STRIDE], l = Math.sqrt(dx*dx+4+dz*dz);
    normals[n] = dx/l; normals[n+1] = 2/l; normals[n+2] = dz/l;
  }
  const geo = new THREE.BufferGeometry();
  for (const [name,data] of [['position',positions],['normal',normals],['color',paint]]) geo.setAttribute(name,new THREE.BufferAttribute(data,3));
  if (street) geo.setAttribute('street',new THREE.BufferAttribute(street,4));
  geo.setIndex(nearIndex);
  function groundY(x,z) {
    const y = plan.platform?.(x,z);
    if (y !== undefined) return y;
    const a = Math.min(SIZE,Math.max(0,x-x0)), b = Math.min(SIZE,Math.max(0,z-z0));
    const i = Math.min(SIZE-1,Math.floor(a)), j = Math.min(SIZE-1,Math.floor(b));
    const p = (j+1)*STRIDE+i+1, u = a-i, v = b-j;
    return heights[p]*(1-Math.max(u,v)) + heights[p+STRIDE+1]*Math.min(u,v)
      + (u>v ? heights[p+1]*(u-v) : heights[p+STRIDE]*(v-u));
  }
  return { geo,groundY };
}

export function createLandscape(scene, seed, palette = createPalette()) {
  const chunks = new Map(), changes = new Map();
  let world;
  const posts = { ally:[], enemy:[] };
  let hooks, queue = [], last = '', region;
  const loaded = (x,z) => chunks.has(key(cell(x),cell(z)));
  const groundY = (x,z) => chunks.get(key(cell(x),cell(z)))?.land.groundY(x,z) ?? 0;
  const indoor = (x,z) => chunks.get(key(cell(x),cell(z)))?.roofs.some(r => boxDistance(r,x,z)<0) ?? false;
  function remember(id,state) {
    changes.delete(id);
    if (state.holes?.length || state.damage?.length || state.props?.length) changes.set(id,state);
    if (changes.size > 512) changes.delete(changes.keys().next().value);
  }
  function load(i,j) {
    const t = world.plan(i,j);
    t.state = changes.get(t.id) ?? {};
    if (t.city) { const c = world.urban(i,j); t.wreckage = wreckPlan(world.cityOf(c),c.seed).chunk(i,j); }
    t.group = new THREE.Group(); t.group.name = 'Arazi '+t.id;
    t.group.position.set(t.x,0,t.z);
    t.land = terrain(t,t.state.holes);
    t.floor = new THREE.Mesh(t.land.geo,palette.ground); t.floor.receiveShadow = true;
    t.group.add(t.floor);
    buildScenery(t,palette,{WATER,DECK});
    chunks.set(t.id,t); scene.add(t.group);
    hooks?.enter(t);
    return t;
  }
  function unload(t) {
    hooks?.leave(t);
    remember(t.id,t.state);
    chunks.delete(t.id);
    scene.remove(t.group);
    t.group.traverse(o => {
      if (!o.isMesh && !o.isLine) return;
      if (o.isInstancedMesh) o.dispose();
      if (o===t.floor) o.geometry.setIndex(null);
      if (!o.userData.sharedGeometry) o.geometry.dispose();
      if (o.userData.ownMaterial) o.material.dispose();
    });
  }
  // Görüş alanının ilerisinde yükle, geri dönüşte sınırda yükleme döngüsüne girme.
  // Kamera askerden ayrılınca iki merkez de korunur.
  function schedule(x,z,body) {
    const next = new Map();
    for (const p of [body,{x,z}]) {
      for (let j=cell(p.z-122); j<=cell(p.z+122); j++) for (let i=cell(p.x-122); i<=cell(p.x+122); i++) {
        const id = key(i,j);
        if (chunks.has(id)) continue;
        const d = distance({x:i*SIZE,z:j*SIZE},p.x,p.z);
        if (d<=122 && (!next.has(id) || next.get(id).d>d)) next.set(id,{i,j,d});
      }
    }
    queue = [...next.values()].sort((a,b)=>a.d-b.d);
    for (const t of chunks.values()) if (distance(t,x,z)>146 && distance(t,body.x,body.z)>146) unload(t);
  }
  function refreshPosts(body) {
    posts.ally.length = posts.enemy.length = 0;
    for (const t of chunks.values()) if (distance(t,body.x,body.z)<86) {
      posts.ally.push(...t.posts.ally); posts.enemy.push(...t.posts.enemy);
    }
  }
  function update(dt,time,x,z,body={x,z}) {
    const focus = [x,z,body.x,body.z].map(a=>Math.floor(a/8)).join(',');
    const moved = focus !== last;
    if (moved) { schedule(x,z,body); last = focus; }
    const next = queue.shift();
    if (next) load(next.i,next.j);
    if (moved || next) refreshPosts(body);
    region = world.climate(x,z);
    palette.time.value = time;
    palette.water.bumpMap?.offset.set(time*.015,time*.065);
    let n=0;
    for (const t of chunks.values()) {
      const d = distance(t,x,z);
      t.group.visible = d<117;
      t.land.geo.setIndex(d<48 ? nearIndex : farIndex);
      t.detail.visible = d<36;
      t.main.castShadow = d<25;
      for (const mesh of t.buildings) { mesh.visible = d<BUILT; mesh.castShadow = d<25; }
      if (t.far) t.far.visible = d>=BUILT; // uzakta parçanın bütün binaları tek sade ağ
      if (d<38 && palette.fires) for(const f of t.fires) {
        if(n<palette.fires.value.length) palette.fires.value[n++].set(f.x,f.y,f.z,.95);
      }
    }
    if (palette.fires && mood.uLamp.value>.1) for (const t of chunks.values()) if (distance(t,x,z)<14) for (const l of t.lamps)
      if (n<palette.fires.value.length) palette.fires.value[n++].set(l.x,l.y,l.z,4*mood.uLamp.value); // yangından artan yer sokak lambasının
    if (palette.fires) while(n<palette.fires.value.length) palette.fires.value[n++].w=0;
  }
  function rebuild(t) {
    t.land.geo.setIndex(null);
    t.land.geo.dispose();
    t.land = terrain(t,t.state.holes);
    t.floor.geometry = t.land.geo;
  }
  function crater(x,z,r) {
    if (indoor(x,z) || !(r>0)) return;
    for (const t of chunks.values()) if (distance(t,x,z)<=r+1) {
      const holes = t.state.holes ??= [];
      holes.push({x,z,r});
      if (holes.length>32) holes.shift();
      rebuild(t);
    }
  }
  function clearCraters() {
    for (const t of chunks.values()) if (t.state.holes) { delete t.state.holes; rebuild(t); }
    for (const state of changes.values()) delete state.holes;
  }
  // Yalnız ilk oyun alanı eşzamanlı kurulur. Ötesi her karede bir parça.
  function restart(nextSeed) {
    for (const t of chunks.values()) unload(t);
    changes.clear(); last = ''; queue = [];
    seed = nextSeed; world = geography(seed);
    for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++) load(i,j);
    refreshPosts(world.start);
    region = world.climate(world.start.x,world.start.z);
  }
  restart(seed);
  return {
    id:'world', name:'Endless Front', chunks, posts, loaded, restart,
    get seed() { return seed; }, get world() { return world; }, get start() { return world.start; },
    bounds:{x0:-Infinity,x1:Infinity,z0:-Infinity,z1:Infinity}, solids:[], covers:[], props:[], corpseSpots:[],
    groundY, indoor, crater, clearCraters, update,
    bind(callbacks) { hooks = callbacks; for (const t of chunks.values()) hooks.enter(t); },
    get region() { return region; }, get pending() { return queue.length; }, get remembered() { return changes.size; },
  };
}
