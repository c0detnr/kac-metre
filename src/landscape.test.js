import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { geography, cell, zones } from './geography.js';
import { createLandscape, terrain } from './landscape.js';
import { createSpace } from './body.js';
import { createNav } from './nav.js';
import { busWreck, carWreck, tankWreck, tuftGeometry } from './ruins.js';
import { cityKit } from './city.js';

const close = (a,b) => assert.ok(Math.abs(a-b)<.00001, a+' ≠ '+b);
function field(seed=42) {
  // GPU ve dokular olmadan gerçek zemin, binalar, geçitler ve çarpışmalar.
  const scene = new THREE.Scene(), plain = new THREE.MeshBasicMaterial();
  const map = createLandscape(scene,seed,{time:{value:0},water:plain,ground:plain,grass:plain,hard:plain,
    cars:[carWreck(false),carWreck(true)],tuft:tuftGeometry(),city:cityKit(),tank:tankWreck(),bus:busWreck()});
  const space = createSpace({bounds:map.bounds});
  const nav = createNav({space,bounds:map.bounds,groundY:map.groundY,loaded:map.loaded});
  map.bind({
    enter(t) { t.solids.forEach(space.add); nav.refresh(t.x,t.z,33); },
    leave(t) { t.solids.forEach(space.remove); nav.refresh(t.x,t.z,33); },
  });
  function visit(x,z,body) {
    let n=0;
    do {
      map.update(1/30,n++,x,z,body);
      assert.ok(n<80);
    } while(map.pending);
    assert.equal(scene.children.length,map.chunks.size);
  }
  return {map,space,nav,visit};
}

test('tohum ve konum planı belirler, negatif sınırlar ve iklim süreklidir',()=>{
  const a=geography(37), b=geography(37);
  assert.equal(cell(-32),0); assert.equal(cell(-32.001),-1);
  assert.notDeepEqual(a.start,geography(38).start);
  const types=new Set();
  for(let i=-8;i<=8;i++) for(let j=-4;j<=4;j++) {
    const p=a.plan(i,j), q=b.plan(i,j);
    types.add(p.type);
    assert.deepEqual(p.roads,q.roads); assert.deepEqual(p.sites,q.sites);
    const l=a.climate(p.x+32-.00001,p.z), r=b.climate(p.x+32+.00001,p.z);
    for (const k of ['fog','wind','light','echo','r','g','b']) close(l[k],r[k]);
    for (const s of p.sites) {
      if (s.drive) {
        const [[x,z]]=s.drive;
        close(z,a.roadZ(j,x));
      }
      for(const dx of [-.5,.5]) for(const dz of [-.5,.5]) close(p.surface(s.x+s.w*dx,s.z+s.d*dz).h,s.y);
    }
  }
  assert.deepEqual(types,new Set(Object.keys(zones)));
});

test('başlangıç caddesi iki yakası da yoğun yapılaşmış bir şehrin içinde',()=>{
  for(const seed of [0,42,123,937,4294967295]) {
    const world=geography(seed), blocks=[], banks=[];
    for(let i=-1;i<=3;i++) for(let j=-1;j<=1;j++) {
      const t=world.plan(i,j);
      assert.ok(t.city);
      if(t.river) banks.push(t);
      else {
        assert.equal(t.type,'city');
        assert.ok(t.sites.filter(s=>s.kind==='block').length>=3);
        blocks.push(t);
      }
    }
    assert.equal(banks.length,3);
    assert.equal(blocks.length,12);
    assert.ok(blocks.flatMap(t=>t.sites).length>=60);
    const bridge=banks.find(t=>t.crossing.bridge);
    for(const sign of [-1,1]) assert.equal(world.zone(bridge.i+sign,0),'city');
    const styles=world.plan(0,0).sites.filter(s=>s.kind==='block').map(s=>s.style);
    assert.deepEqual(styles.sort(),[0,1,2,3]);
  }
});

test('komşu parçaların yüksekliği, eğimi ve yol boyası iki yönde de birleşir',()=>{
  for(const seed of [0,42,937,4294967295]) {
    const world=geography(seed);
    for(let j=-2;j<=1;j++) for(let i=-4;i<5;i++) {
      const p=world.plan(i,j);
      for(const [dx,dz] of [[1,0],[0,1]]) {
        const q=world.plan(i+dx,j+dz);
        for(let k=-32;k<=32;k++) for(let d=-1;d<=1;d++) {
          const x=p.x+(dx?32+d:k), z=p.z+(dz?32+d:k);
          const a=p.surface(x,z), b=q.surface(x,z);
          close(a.h,b.h); close(Math.min(a.road,4),Math.min(b.road,4));
          if(!d) { close(a.bank,b.bank); close(a.pad,b.pad); close(a.cut,b.cut); }
        }
      }
      if (p.track!==null) assert.deepEqual(p.rails[0][1],world.plan(i,j+1).rails[0][0]);
      if(p.river) assert.deepEqual(p.river.at(-1),world.plan(i,j+1).river[0]);
    }
  }
});

test('çizilen üçgen, basılan yüzey ve sınırdaki krater aynı kotta',()=>{
  const w=geography(42), holes=[{x:-32,z:14,r:3}];
  const a=terrain(w.plan(-1,0),holes), b=terrain(w.plan(0,0),holes);
  const mesh=new THREE.Mesh(b.geo,new THREE.MeshBasicMaterial());
  for (const [x,z] of [[-31.8,14.1],[6.32,-3.52],[19.7,-4.88],[0,0]]) {
    const ray=new THREE.Raycaster(new THREE.Vector3(x,20,z),new THREE.Vector3(0,-1,0));
    close(ray.intersectObject(mesh)[0].point.y,b.groundY(x,z));
  }
  for(let j=0;j<=64;j++) {
    close(a.groundY(-32,j-32),b.groundY(-32,j-32));
    for(let k=0;k<3;k++) close(a.geo.attributes.normal.array[(j*65+64)*3+k],b.geo.attributes.normal.array[j*65*3+k]);
  }
});

test('köprü ve sığlık yürünür, derin su geçilmez, bot kıyıdan geçide sapar',()=>{
  const {map,space,nav,visit}=field();
  for(const i of [-5,0,7]) {
    const col=map.world.riverColumn(i);
    visit(col*64,30);
    for (const j of [0,1]) {
      const {crossing:c}=map.chunks.get(col+','+j);
      const {x,z}=c;
      assert.equal(c.bridge,j===0);
      for(let u=-14;u<=14;u+=.25) assert.ok(nav.free(x+u,z));
      const pos={x:x-13,z};
      space.move(pos,26,0,.35,map.groundY(pos.x,pos.z)); close(pos.x,x+13);
      assert.equal(nav.free(x,z+11),false);
      const a={x:x-12,z:z+11}, b={x:x+12,z:z+11};
      const path=nav.path(a,b);
      assert.ok(path?.length>=3);
      assert.ok(path.some(p=>Math.abs(p.z-z)<4));
      assert.ok(path.every(p=>nav.free(p.x,p.z)));
    }
  }
});

test('parça yüklemesi sınırlı, uzak gözlem asker çevresini korur, dönüşte sahne ve krater tanınır',()=>{
  const {map,visit,nav}=field();
  const home=map.chunks.get('0,0'), y=map.groundY(0,0);
  const snapshot=home.solids.map(s=>[s.x,s.z,s.material]);
  map.crater(0,0,2);
  const dug=map.groundY(0,0);
  assert.ok(dug<y-.1);
  visit(620,-440,map.start);
  assert.ok(map.loaded(0,0) && map.loaded(620,-440));
  for(const x of [260,715,20000,-45000]) {
    visit(x,-2);
    assert.ok(map.chunks.size<35);
    assert.ok(!map.loaded(0,0)); assert.equal(nav.free(0,0),false);
    const z=map.world.roadZ(0,x);
    assert.ok(nav.free(x,z));
  }
  visit(0,0);
  const back=map.chunks.get('0,0');
  assert.notEqual(home,back); assert.deepEqual(back.solids.map(s=>[s.x,s.z,s.material]),snapshot);
  close(map.groundY(0,0),dug);
  map.clearCraters(); close(map.groundY(0,0),y);
  map.crater(0,0,2);
  map.restart(42); close(map.groundY(0,0),y); assert.equal(map.remembered,0);
  map.restart(43); assert.notEqual(map.seed,42); assert.ok(nav.free(map.start.x,map.start.z));
});

test('binaların iki girişi de açık, duvarları ve çatıları katı, ana yol kesintisiz',()=>{
  const {map,nav,space,visit}=field(123);
  const checked=new Set();
  for (let i=-7;i<=8;i+=2) {
    visit(i*64,0);
    for(const t of map.chunks.values()) {
      if(checked.has(t.id)) continue;
      checked.add(t.id);
      for(const s of t.sites) {
        assert.ok(map.indoor(s.x,s.z));
        for (let d=-s.d/2-1;d<s.d/2+1;d+=.25) assert.ok(nav.free(s.x,s.z+d));
        assert.ok(!nav.free(s.x+s.w/2,s.z));
        assert.ok(space.raycast({x:s.x,y:s.y+1,z:s.z},{x:s.x,y:s.y+10,z:s.z}));
      }
      for(const [line] of t.roads) for(const [x,z] of line) {
        if(map.loaded(x,z)) assert.ok(nav.free(x,z),t.id+' yol '+x+' '+z);
      }
    }
  }
  assert.ok(checked.size>60);
});
