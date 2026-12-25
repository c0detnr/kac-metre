import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { geography, cell, zones } from './geography.js';
import { boxDistance, characters, overlap, place } from './cityplan.js';
import { createLandscape, terrain } from './landscape.js';
import { createSpace } from './body.js';
import { createNav } from './nav.js';
import { busWreck, carWreck, tuftGeometry } from './ruins.js';
import { cityKit } from './city.js';
import { wreckKit } from './wreckage.js';

const close = (a,b) => assert.ok(Math.abs(a-b)<.00001, a+' ≠ '+b);
function field(seed=42) {
  // GPU ve dokular olmadan gerçek zemin, binalar, geçitler ve çarpışmalar.
  const scene = new THREE.Scene(), plain = new THREE.MeshBasicMaterial();
  const map = createLandscape(scene,seed,{time:{value:0},water:plain,ground:plain,grass:plain,hard:plain,
    cars:[carWreck(false),carWreck(true)],tuft:tuftGeometry(),city:cityKit(),wreck:wreckKit(),bus:busWreck()});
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
  for(let i=-14;i<=14;i++) for(let j=-10;j<=10;j++) {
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
      for(const dx of [-.5,.5]) for(const dz of [-.5,.5]) {
        const [x,z]=place(s,s.w*dx,s.d*dz); // dönük binanın dört köşesi de düz zeminde
        close(p.surface(x,z).h,s.y);
      }
    }
  }
  assert.deepEqual(types,new Set(Object.keys(zones)));
});

test('şehir bir bütündür: aynı tohum, gezme sırası, boyut, meydan ve farklı sokak yönleri',()=>{
  const shot=(world,c,order)=>{
    const out=new Map();
    for(const [i,j] of order) { const {sites,around,roads,stalls,stations}=world.plan(i,j); out.set(i+','+j,{sites,around,roads,stalls,stations}); }
    return [...out].sort(([a],[b])=>a<b?-1:1);
  };
  for(const seed of [0,42,123,937,4294967295]) {
    const world=geography(seed), c=world.urban(0,0), cells=[];
    for(let i=c.i0;i<=c.i1;i++) for(let j=c.j0;j<=c.j1;j++) cells.push([i,j]);
    const again=geography(seed);
    for(const far of [[12,0],[0,12],[12,12],[-12,0],[0,-12],[-12,12],[24,0]]) for(let j=-2;j<=2;j++) { const d=again.urban(far[0]+2,far[1]+j); if(d) again.cityOf(d); } // ilk şehir önbellekten düşer
    const all=shot(world,c,cells);
    assert.deepEqual(all,shot(again,c,cells.toReversed()));
    const sites=all.flatMap(([,p])=>p.sites), city=world.cityOf(c);
    assert.equal(sites.length,city.sites.length); // her bina tek parçanın
    assert.ok(sites.length>=70);
    assert.ok(all.reduce((n,[,p])=>n+p.stalls.length,0)>=4);
    assert.ok(new Set(sites.map(s=>Math.round(s.rot*20))).size>15);
    assert.ok(sites.some(s=>s.x<city.rx) && sites.some(s=>s.x>city.rx));
    assert.ok(city.road(world.start.x,world.start.z)<-4);
    // Bir uçtan ötekine koşarak bir dakika. Başlangıç köprünün dibinde.
    for(const axis of ['x','z']) {
      const v=city.streets.flatMap(s=>[s.a,s.b]).map(a=>a[axis==='x'?0:1]), size=Math.max(...v)-Math.min(...v);
      assert.ok(size>=250 && size<=340,axis+' '+size);
    }
    assert.ok(Math.hypot(world.start.x-city.rx,world.start.z)<80);
  }
});

test('binalar birbirine, yola ve nehre girmez',()=>{
  for(const seed of [0,42,123,937,2024]) {
    const world=geography(seed), city=world.cityOf(world.urban(0,0));
    for(const [n,s] of city.sites.entries()) {
      assert.equal(city.inTown(s.x,s.z),!s.edge); // dış mahalle evleri çevre sokağının ötesinde
      for(const o of city.sites.slice(n+1)) if(Math.hypot(o.x-s.x,o.z-s.z)<23) assert.ok(!overlap(s,o));
      for(let u=-.5;u<=.5;u+=.1) for(let v=-.5;v<=.5;v+=.25) {
        const [x,z]=place(s,s.w*u,s.d*v);
        assert.ok(city.road(x,z)>1,'yol '+x+' '+z); assert.ok(Math.abs(x-city.rx)>30);
      }
    }
  }
});

test('bütün sokaklar başlangıca ve kır yollarına bağlı',()=>{
  for(const seed of [0,42,123,937,2024]) {
    const world=geography(seed), c=world.urban(0,0), city=world.cityOf(c), seen=new Set(), id=(a,b)=>a+','+b;
    const first=[Math.round(world.start.x),Math.round(world.start.z)], queue=[first]; seen.add(id(...first));
    for(let n=0;n<queue.length;n++) for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x=queue[n][0]+dx, z=queue[n][1]+dz;
      if(x<city.x0 || x>city.x1 || z<city.z0 || z>city.z1 || seen.has(id(x,z)) || city.road(x,z)>0) continue;
      seen.add(id(x,z)); queue.push([x,z]);
    }
    for(let i=c.i0;i<=c.i1;i++) for(let j=c.j0;j<=c.j1;j++) for(const p of world.plan(i,j).stations)
      assert.ok(seen.has(id(Math.round(p.x),Math.round(p.z))),'kopuk sokak '+p.x+' '+p.z);
    // Dört yanda da kıra sürülen bir yol var ve en yakını 150 m içinde.
    const exits=[];
    for(const j of [c.hub-2,c.hub,c.hub+2]) for(const x of [city.x0,city.x1]) exits.push([x,world.roadZ(j,x)]);
    for(let i=c.i0;i<=c.i1;i++) if(i%3===0) for(const z of [city.z0,city.z1]) exits.push([world.roadX(i,z),z]);
    for(const z of [city.z0,city.z1]) assert.ok(exits.some(e=>e[1]===z));
    for(const [x,z] of exits) assert.ok(seen.has(id(Math.round(x),Math.round(z))));
    assert.ok(Math.min(...exits.map(([x,z])=>Math.hypot(x-world.start.x,z-world.start.z)))<150);
  }
});

test('şehirden çıkınca dört yanda ayrı mekânlar ve kesintisiz yol var, şehirler arası kır',()=>{
  for(const seed of [0,42,123,937,2024]) {
    const world=geography(seed), c=world.urban(0,0);
    const count=cells=>{ const n={}; for(const [i,j] of cells) { const z=world.zone(i,j); if(z!=='river') n[z]=(n[z]??0)+1; } return Object.entries(n).sort((a,b)=>b[1]-a[1])[0][0]; };
    const span=[-2,0,2], themes=[
      count(span.map(j=>[c.i0-1,c.hub+j])), count(span.map(j=>[c.i1+1,c.hub+j])),
      count([-2,-1,1,2].map(i=>[c.river+i,c.j0-2])), count([-2,-1,1,2].map(i=>[c.river+i,c.j1+2]))];
    assert.ok(new Set(themes).size>=3,themes.join());
    const near=new Set();
    for(let i=c.i0-3;i<=c.i1+3;i++) for(let j=c.j0-3;j<=c.j1+3;j++) near.add(world.zone(i,j));
    assert.ok(near.size>=7,[...near].join());
    // Ana yol bir sonraki şehre kadar tek parça
    let road=0;
    for(let i=c.i1+1;!world.urban(i,0) && i<c.i1+20;i++) {
      const p=world.plan(i,0); road++;
      for(let x=p.x-32;x<=p.x+32;x+=2) assert.ok(p.surface(x,world.roadZ(0,x)).road<0);
    }
    assert.ok(road>=6);
    assert.ok(Math.abs(world.roadZ(0,416.01)-world.roadZ(0,415.99))<.1);
  }
});

test('komşu parçaların yüksekliği, eğimi ve yol boyası iki yönde de birleşir',()=>{
  for(const seed of [0,42,937,4294967295]) {
    const world=geography(seed);
    const c=world.urban(0,0);
    // Şehrin içi, iki yan kenarı, üst köşesi ve kır
    const cells=[[c.i0-1,c.j0-1],[c.i0-1,c.j0],[c.i0-1,0],[c.i1,0],[c.i1,1],[c.i1,c.j1],[-3,c.j0-1],[-2,c.j1],[c.river,c.j0-1],[c.river,c.j1],[c.river-1,0],[c.river,0],[c.river,1],[-1,0],[0,0],[3,-2],[4,2],[0,3],[6,0],[7,0],[6,5],[7,1],[15,-3]];
    for(const [i,j] of cells) {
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
      if (p.track!==null && world.plan(i,j+1).track!==null) assert.deepEqual(p.rails[0][1],world.plan(i,j+1).rails[0][0]);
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
  for(const i of [-30,0,20]) {
    const col=map.world.riverColumn(i);
    const country=[-9,-8,-7,-6,-5,5,6,7,8,9].find(j=>!map.world.urban(col,j) && !map.world.urban(col,j+1) && j%2===0);
    visit(col*64,country*64+30);
    for (const j of [country,country+1]) {
      const {crossing:c}=map.chunks.get(col+','+j);
      const {x,z}=c;
      assert.equal(c.bridge,j===country);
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

test('kentte üç köprü var; iki yaka yürünür, rıhtım ve tabliye basılan kotla aynı, derin su kapalı',()=>{
  for(const seed of [42,7,123]) {
    const {map,nav,space,visit}=field(seed), w=map.world, c=w.urban(0,0), x=c.river*64, types=[];
    for(let j=c.j0;j<=c.j1;j++) {
      visit(x,j*64);
      const t=map.chunks.get(c.river+','+j), k=t.crossing;
      types.push(k?.type);
      // Her parçadan karşı yakaya yol: geçitsiz parçada bot komşu köprüye sapar.
      const path=nav.path({x:x-26,z:j*64},{x:x+26,z:j*64});
      assert.ok(path?.length>1,seed+' yaka '+j); assert.ok(path.every(p=>nav.free(p.x,p.z)));
      for(const s of t.stairs) for(let e=1;e>-4;e-=.25) assert.ok(nav.free(x+s.side*(19+e),s.z),'basamak '+e);
      if(!k) { assert.ok(!nav.free(x+18,j*64+1)); continue; }
      const pos={x:x-24,z:k.z};
      space.move(pos,48,0,.35,map.groundY(pos.x,pos.z)); close(pos.x,x+24);
      for(let u=-26;u<26;u+=.25) assert.ok(Math.abs(map.groundY(x+u,k.z)-map.groundY(x+u+.25,k.z))<.3,k.type+' basamak '+u);
      assert.ok(!nav.free(x,k.z+k.d/2+1));
    }
    assert.deepEqual(types.filter(Boolean).toSorted(),['broken','foot','great']);
  }
});

test('zemin kaplaması, direkler ve bordür komşu parçada aynı, eşya sırayı bozmaz',()=>{
  const make=()=>field(42), a=make(), b=make(), {world}=a.map, c=world.urban(0,0);
  for(let i=c.i0;i<c.i1;i++) for(let j=c.j0;j<=c.j1;j++) {
    const p=terrain(world.plan(i,j)).geo.attributes.street.array, q=terrain(world.plan(i+1,j)).geo.attributes.street.array;
    for(let k=0;k<65;k++) for(let n=0;n<4;n++) close(p[(k*65+64)*4+n],q[k*65*4+n]);
  }
  a.visit(0,0); b.visit(140,60); b.visit(-90,-40); b.visit(0,0);
  for(const [id,t] of a.map.chunks) if(b.map.chunks.has(id)) assert.deepEqual(t.solids,b.map.chunks.get(id).solids);
  for(const t of a.map.chunks.values()) for(const o of t.poles ?? []) {
    assert.ok(world.cityOf(c).road(o.x,o.z)>.3 && !a.map.indoor(o.x,o.z));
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
  for(const x of [390,715,20000,-45000]) {
    visit(x,-2);
    assert.ok(map.chunks.size<35);
    assert.ok(!map.loaded(0,0)); assert.equal(nav.free(0,0),false);
    const line=[...map.chunks.values()].find(t=>t.j===0 && t.roads.length).roads.flatMap(([line])=>line).filter(([a,b])=>map.loaded(a,b));
    assert.ok(line.length); for(const p of line) assert.ok(nav.free(...p));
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

test('binaların iki girişi de açık, duvarları ve çatıları katı, yollar kesintisiz',()=>{
  const {map,nav,space,visit}=field(123);
  const checked=new Set();
  for (const [x,z] of [[-7,0],[-4,-4],[-3,4],[0,0],[3,-3],[4,4],[6,0],[10,0],[13,2]]) {
    visit(x*64,z*64);
    for(const t of map.chunks.values()) {
      if(checked.has(t.id)) continue;
      checked.add(t.id);
      for(const s of t.sites) {
        // Bina komşuya taşabilir; kapı önü ancak o parça da yüklüyken sınanır.
        const at=(u,v)=>place({rot:0,...s},u,v), free=(u,v)=>{ const p=at(u,v); return !map.loaded(...p) || nav.free(...p); };
        assert.ok(map.indoor(s.x,s.z));
        for (let d=-s.d/2-1;d<s.d/2+1;d+=.25) assert.ok(free(0,d),t.id+' kapı '+at(0,d));
        assert.ok(!nav.free(...at(s.w/2,0)));
        assert.ok(space.raycast({x:s.x,y:s.y+1,z:s.z},{x:s.x,y:s.y+10,z:s.z}));
      }
      for(const [line] of t.roads) for(const [x,z] of line) {
        if(map.loaded(x,z)) assert.ok(nav.free(x,z),t.id+' yol '+x+' '+z);
      }
    }
  }
  assert.ok(checked.size>100);
});

test('komşu parçaya taşan duvar yükleme sırasından bağımsız katıdır',()=>{
  const {map,nav,visit}=field(42);
  visit(0,0);
  let count=0;
  for(const t of map.chunks.values()) for(const s of t.around) {
    for(const side of [-1,1]) for(let v=-s.d/2;v<=s.d/2;v+=.5) {
      const [x,z]=place(s,side*s.w/2,v);
      if(!map.loaded(x,z)) continue;
      count++; assert.ok(!nav.free(x,z));
      if(cell(x)===t.i && cell(z)===t.j) { const [a,b]=place(s,side*(s.w/2-1),v*.9); if(cell(a)===t.i && cell(b)===t.j) { const home=map.chunks.get(cell(s.x)+','+cell(s.z)), under=q=>q.roofs.some(r=>boxDistance(r,a,b)<0); if(home) assert.equal(under(t),under(home)); } }
    }
  }
  assert.ok(count>50);
});

test('bot sokaktan ve kapıdan yol bulur',()=>{
  for(const seed of [42,123]) {
    const {map,nav,visit}=field(seed), {start}=map;
    visit(start.x,start.z);
    const goals=[...map.chunks.values()].flatMap(t=>[...t.stations ?? [],...t.sites]).filter(p=>Math.hypot(p.x-start.x,p.z-start.z)<60);
    let doors=0;
    for(const p of goals.filter((_,n)=>n%3===0)) {
      const path=nav.path(start,p);
      assert.ok(path?.length,p.x+' '+p.z); assert.ok(path.every(q=>nav.free(q.x,q.z)));
      doors+=!!p.kind;
    }
    assert.ok(doors>1);
  }
});

test('karakter tohumdan gelir, başlangıç merkezdir, komşu şehirler farklıdır',()=>{
  for(const seed of [0,42,7,123,2024,31337]) {
    const world=geography(seed), again=geography(seed);
    const at=(w,b,r)=>{ const i=w.riverColumn(b*12); for(const k of [0,-2,2]) { const c=w.urban(i,r*12+k); if(c) return c.character; } };
    assert.equal(at(world,0,0),'center');
    for(let b=-4;b<=4;b++) for(let r=-3;r<=3;r++) {
      const own=at(world,b,r);
      assert.ok(characters[own]);
      for(let db=-1;db<=1;db++) for(let dr=-1;dr<=1;dr++) if(db || dr) assert.notEqual(own,at(world,b+db,r+dr),seed+' '+b+' '+r);
    }
    for(let b=4;b>=-4;b--) assert.equal(at(again,b,1),at(world,b,1)); // sorma sırası etkisiz
    assert.equal(new Set(Array.from({length:8},(_,b)=>at(world,b,0))).size,8);
  }
  assert.notDeepEqual(...[42,7].map(s=>{ const w=geography(s); return [1,2,3].map(b=>{ const i=w.riverColumn(b*12); return [0,-2,2].map(j=>w.urban(i,j)).find(Boolean).character; }); }));
});

test('her karakterde ölçü aynı, meydan, sokak ve kapılar yürünerek ulaşılır, dışarıda ev var',()=>{
  const {map,nav,visit}=field(42), w=map.world;
  for(let b=0;b<8;b++) {
    const i=w.riverColumn(b*12), c=[0,-2,2].map(j=>w.urban(i,j)).find(Boolean), city=w.cityOf(c), {start}=city;
    for(const k of [0,1]) { const v=city.streets.flatMap(s=>[s.a,s.b]).map(a=>a[k]), size=Math.max(...v)-Math.min(...v); assert.ok(size>=250 && size<=340,c.character+' '+size); }
    assert.ok(city.sites.length>=60 && city.sites.filter(s=>s.edge).length>=10,c.character+' '+city.sites.length);
    if(!['market',undefined].includes(city.character.square)) assert.ok(city.props.length>7,c.character+' meydan '+city.props.length);
    if(['rail','parade'].includes(city.character.square)) assert.ok(city.sites.some(s=>s.style===7),c.character+' anıt yapı');
    visit(start.x,start.z);
    const goals=[...map.chunks.values()].filter(t=>t.city).flatMap(t=>[...t.stations,...t.sites]).filter(p=>Math.hypot(p.x-start.x,p.z-start.z)<75);
    assert.ok(goals.length>40);
    for(const p of goals.filter((_,n)=>n%4===0)) assert.ok(nav.path(start,p)?.length,c.character+' '+(p.kind ?? 'sokak')+' '+p.x+' '+p.z);
    // Çevre sokağından dış mahalleye
    const far=city.sites.filter(s=>s.edge).slice(0,3);
    for(const s of far) {
      visit(s.x,s.z);
      const [x,z]=place(s,0,s.d/2+1), street=[...map.chunks.values()].filter(t=>t.city).flatMap(t=>t.stations).sort((p,q)=>Math.hypot(p.x-x,p.z-z)-Math.hypot(q.x-x,q.z-z))[0];
      assert.ok(nav.path(street,{x,z})?.length,c.character+' dış ev '+x+' '+z);
    }
  }
});
